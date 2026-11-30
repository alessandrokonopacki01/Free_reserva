
const wordMode = document.getElementById("wordMode");
const pdfMode = document.getElementById("pdfMode");

const arquivo = document.getElementById("arquivo");
const nomeArquivo = document.getElementById("nomeArquivo");
const titulo = document.getElementById("tituloConversao");

const converter = document.getElementById("converter");
const salvarPDF = document.getElementById("salvarPDF");
const limpar = document.getElementById("limpar");

const status = document.getElementById("status");
const preview = document.getElementById("preview");
const visualizacao = document.getElementById("visualizacao");
const dropArea = document.getElementById("dropArea");

let modo = "word";
let arquivoSelecionado = null;
let processando = false;

const LIMITE = 20 * 1024 * 1024;

function mensagem(texto) {
    status.textContent = texto;
}

function limparPreview() {

    preview.replaceChildren();

    visualizacao.hidden = true;
    salvarPDF.hidden = true;

}

function limparArquivo() {

    if (processando) return;

    arquivoSelecionado = null;
    arquivo.value = "";

    nomeArquivo.textContent = "Nenhum arquivo selecionado.";

    converter.disabled = true;

    limparPreview();
    mensagem("");

}

/* ALTERAR MODO DE CONVERSÃO */

function alterarModo(novoModo) {

    if (processando) return;

    limparArquivo();

    modo = novoModo;

    wordMode.classList.toggle("ativa", modo === "word");
    pdfMode.classList.toggle("ativa", modo === "pdf");

    wordMode.setAttribute("aria-pressed", modo === "word");
    pdfMode.setAttribute("aria-pressed", modo === "pdf");

    if (modo === "word") {

        titulo.textContent = "Word para PDF";
        arquivo.accept = ".docx";

    } else {

        titulo.textContent = "PDF para Word";
        arquivo.accept = ".pdf";

    }

}

wordMode.addEventListener("click", () => {
    alterarModo("word");
});

pdfMode.addEventListener("click", () => {
    alterarModo("pdf");
});

/* SELEÇÃO DE ARQUIVOS */

function selecionarArquivo(file) {

    if (!file || processando) return;

    limparPreview();

    arquivoSelecionado = null;
    converter.disabled = true;

    const extensao = modo === "word" ? ".docx" : ".pdf";

    if (!file.name.toLowerCase().endsWith(extensao)) {

        arquivo.value = "";
        nomeArquivo.textContent = "Arquivo incompatível.";
        mensagem("Selecione um arquivo " + extensao);

        return;

    }

    if (file.size > LIMITE || file.size === 0) {

        arquivo.value = "";
        nomeArquivo.textContent = "Arquivo inválido.";
        mensagem("Utilize arquivos de até 20 MB.");

        return;

    }

    arquivoSelecionado = file;

    const tamanho = (file.size / 1024 / 1024).toFixed(2);

    nomeArquivo.textContent = file.name + " — " + tamanho + " MB";

    mensagem("");

    converter.disabled = false;

}

arquivo.addEventListener("change", () => {

    selecionarArquivo(arquivo.files[0]);

});

/* ARRASTAR E SOLTAR */

dropArea.addEventListener("dragover", event => {

    event.preventDefault();

    if (!processando) {
        dropArea.classList.add("arrastando");
    }

});

dropArea.addEventListener("dragleave", () => {

    dropArea.classList.remove("arrastando");

});

dropArea.addEventListener("drop", event => {

    event.preventDefault();

    dropArea.classList.remove("arrastando");

    selecionarArquivo(event.dataTransfer.files[0]);

});

/* PROTEÇÃO CONTRA REFERÊNCIAS EXTERNAS DO WORD */

async function prepararWord(buffer) {

    const zip = await window.JSZip.loadAsync(buffer);

    if (!zip.file("word/document.xml")) {
        throw new Error("Documento Word inválido.");
    }

    const entradas = Object.values(zip.files);

    if (entradas.length > 5000) {
        throw new Error("Documento muito complexo.");
    }

    for (const entrada of entradas) {

        if (entrada.dir || !entrada.name.endsWith(".rels")) {
            continue;
        }

        const conteudo = await entrada.async("string");

        const xml = new DOMParser().parseFromString(
            conteudo,
            "application/xml"
        );

        if (xml.querySelector("parsererror")) {
            throw new Error("Documento Word inválido.");
        }

        const relacionamentos = Array.from(
            xml.getElementsByTagNameNS("*", "Relationship")
        );

        for (const rel of relacionamentos) {

            const tipo = rel.getAttribute("TargetMode") || "";
            const destino = rel.getAttribute("Target") || "";

            if (
                tipo.toLowerCase() === "external" ||
                /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(destino.trim())
            ) {

                rel.remove();

            }

        }

        zip.file(
            entrada.name,
            new XMLSerializer().serializeToString(xml)
        );

    }

    return await zip.generateAsync({
        type: "arraybuffer"
    });

}

/* WORD PARA PDF */

async function wordParaPDF() {

    if (!window.docx?.renderAsync || !window.JSZip) {

        throw new Error(
            "Bibliotecas não carregadas. Recarregue a página."
        );

    }

    mensagem("Preparando documento Word...");

    const buffer = await arquivoSelecionado.arrayBuffer();

    const documentoSeguro = await prepararWord(buffer);

    visualizacao.hidden = false;

    await window.docx.renderAsync(
        documentoSeguro,
        preview,
        preview,
        {
            className: "docx",
            inWrapper: true,
            breakPages: true,
            ignoreLastRenderedPageBreak: false,
            ignoreWidth: false,
            ignoreHeight: false,
            ignoreFonts: false,
            renderAltChunks: false,
            useBase64URL: true
        }
    );

    // Desativa links existentes no documento.

    preview.querySelectorAll("a").forEach(link => {
        link.removeAttribute("href");
        link.removeAttribute("target");
    });

    await document.fonts.ready;

    await Promise.all(
        Array.from(preview.querySelectorAll("img"))
            .map(img => img.decode().catch(() => {}))
    );

    salvarPDF.hidden = false;

    mensagem(
        "Documento preparado! Confira a visualização " +
        "e clique em Salvar como PDF."
    );

}

/* SALVAR PDF PELA IMPRESSÃO DO NAVEGADOR */

salvarPDF.addEventListener("click", () => {

    if (salvarPDF.hidden || processando) return;

    window.print();

});

/* EXTRAIR LINHAS DE TEXTO DO PDF */

function extrairLinhas(items) {

    const linhas = [];

    let linha = "";
    let anterior = null;

    function finalizarLinha() {

        if (linha.trim()) {
            linhas.push(linha.trim());
        }

        linha = "";
        anterior = null;

    }

    for (const item of items) {

        if (typeof item.str !== "string") continue;

        const x = item.transform[4];
        const y = item.transform[5];
        const altura = Math.max(1, item.height || 10);

        if (
            anterior &&
            Math.abs(y - anterior.y) > altura * 0.4
        ) {

            finalizarLinha();

        }

        if (
            linha &&
            anterior &&
            !/\s$/.test(linha) &&
            !/^\s/.test(item.str) &&
            x - anterior.fim > altura * 0.12
        ) {

            linha += " ";

        }

        linha += item.str.replace(
            /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,
            ""
        );

        anterior = {
            y,
            fim: x + (item.width || 0)
        };

        if (item.hasEOL) {

            finalizarLinha();

        }

    }

    finalizarLinha();

    return linhas;

}

/* DOWNLOAD LOCAL */

function baixarArquivo(blob, nome) {

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = nome;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => {

        URL.revokeObjectURL(url);

    }, 30000);

}

/* PDF PARA WORD */

async function pdfParaWord() {

    mensagem("Carregando bibliotecas de conversão...");

    const pdfjs = await import(
        "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs"
    );

    const docx = await import(
        "https://cdn.jsdelivr.net/npm/docx@9.5.1/dist/index.mjs"
    );

    pdfjs.GlobalWorkerOptions.workerSrc =
        "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

    const buffer = await arquivoSelecionado.arrayBuffer();

    const tarefa = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        isEvalSupported: false,
        disableFontFace: true,
        enableXfa: false
    });

    try {

        const pdf = await tarefa.promise;

        if (pdf.numPages > 150) {

            throw new Error(
                "Nesta versão, o limite é de 150 páginas."
            );

        }

        const paragrafos = [];

        let paginasComTexto = 0;
        let paginasSemTexto = 0;

        for (let i = 1; i <= pdf.numPages; i++) {

            mensagem(
                "Convertendo página " + i +
                " de " + pdf.numPages + "..."
            );

            const pagina = await pdf.getPage(i);

            const conteudo = await pagina.getTextContent();

            const linhas = extrairLinhas(conteudo.items);

            if (linhas.length === 0) {

                paginasSemTexto++;

                linhas.push("[Página sem texto extraível]");

            } else {

                paginasComTexto++;

            }

            linhas.forEach((linha, indice) => {

                paragrafos.push(

                    new docx.Paragraph({

                        text: linha,

                        pageBreakBefore:
                            i > 1 && indice === 0,

                        spacing: {
                            after: 0
                        }

                    })

                );

            });

            pagina.cleanup();

        }

        if (paginasComTexto === 0) {

            throw new Error(
                "O PDF não possui texto extraível. " +
                "Documentos digitalizados precisam de OCR."
            );

        }

        mensagem("Gerando documento Word...");

        const documento = new docx.Document({

            sections: [
                {
                    children: paragrafos
                }
            ]

        });

        const blob = await docx.Packer.toBlob(documento);

        const nome = arquivoSelecionado.name.replace(
            /\.pdf$/i,
            ".docx"
        );

        baixarArquivo(blob, nome);

        mensagem(
            "Documento Word gerado com sucesso! " +
            (paginasSemTexto > 0
                ? paginasSemTexto +
                  " página(s) sem texto foram sinalizadas. "
                : "") +
            "Confira a formatação do documento."
        );

    } finally {

        await tarefa.destroy().catch(() => {});

    }

}

/* BOTÃO PRINCIPAL */

converter.addEventListener("click", async () => {

    if (!arquivoSelecionado || processando) return;

    processando = true;

    converter.disabled = true;
    limpar.disabled = true;
    arquivo.disabled = true;
    wordMode.disabled = true;
    pdfMode.disabled = true;

    limparPreview();

    mensagem("Processando localmente...");

    try {

        if (modo === "word") {

            await wordParaPDF();

        } else {

            await pdfParaWord();

        }

    } catch (erro) {

        console.error(erro);

        limparPreview();

        mensagem(
            "Erro na conversão: " +
            (erro.message || "Arquivo incompatível.")
        );

    } finally {

        processando = false;

        converter.disabled = !arquivoSelecionado;
        limpar.disabled = false;
        arquivo.disabled = false;
        wordMode.disabled = false;
        pdfMode.disabled = false;

    }

});

limpar.addEventListener("click", limparArquivo);
