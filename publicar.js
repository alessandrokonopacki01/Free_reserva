import { auth } from "./firebase.js";

import {
    GoogleAuthProvider,
    signInWithPopup,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

const botao = document.getElementById("btnPublicar");

const provider = new GoogleAuthProvider();

const idPublicacao = crypto.randomUUID();

let ocupado = false;

botao.disabled = true;

function atualizarBotao() {

    botao.disabled = ocupado;

    botao.textContent = auth.currentUser
        ? "Publicar anúncio"
        : "Entrar com Google para publicar";
}

onAuthStateChanged(auth, atualizarBotao);

async function chamarAPI(dados) {

    const token = await auth.currentUser.getIdToken();

    const resposta = await fetch("/api/contrata", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(dados)
    });

    const resultado = await resposta.json();

    if (!resposta.ok) {
        throw new Error(resultado.erro || "Erro na operação");
    }

    return resultado;
}

botao.addEventListener("click", async () => {

    if (ocupado) return;

    ocupado = true;
    botao.disabled = true;

    try {

        if (!auth.currentUser) {

            await signInWithPopup(auth, provider);

            await chamarAPI({
                acao: "cadastro"
            });

            alert("Login realizado! Agora você pode publicar.");

            return;
        }

        botao.textContent = "Publicando...";

        const resultado = await chamarAPI({

            acao: "publicar",

            id: idPublicacao,

            nome: document.getElementById("nome").value,

            telefone: document.getElementById("telefone").value,

            categoria: document.getElementById("categoria").value,

            cidade: document.getElementById("cidade").value,

            titulo: document.getElementById("titulo").value,

            descricao: document.getElementById("descricao").value
        });

        if (resultado.notificacao === "falhou") {

            alert("Serviço publicado! O aviso push não pôde ser enviado.");

        } else {

            alert("Serviço publicado com sucesso!");
        }

        window.location.href = "index.html";

    } catch (erro) {

        alert(erro.message);

    } finally {

        ocupado = false;

        atualizarBotao();
    }
});