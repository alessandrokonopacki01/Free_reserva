import admin from "firebase-admin";
import { db } from "../firebase-admin.js";

const TOPICO = "contrata-novos-servicos";
const SITE = "https://free-reserva-azyv.vercel.app";

const CATEGORIAS = [
    "Construção",
    "Elétrica",
    "Informática",
    "Aulas Particulares",
    "Limpeza",
    "Jardinagem",
    "Vaga de Emprego",
    "Outros"
];

const CIDADES = [
    "Reserva",
    "Ponta Grossa",
    "Cândido de Abreu",
    "Telêmaco Borba"
];

async function garantirCadastro(usuario) {

    const ref = db.collection("usuarios").doc(usuario.uid);

    await db.runTransaction(async tx => {

        const registro = await tx.get(ref);

        if (!registro.exists) {
            tx.create(ref, {
                nome: usuario.name || "",
                email: usuario.email,
                creditos: 0,
                tipo: "profissional",
                criadoEm: admin.firestore.Timestamp.now()
            });
        }
    });
}

export default async function handler(req, res) {

    if (req.method !== "POST") {
        return res.status(405).json({
            erro: "Método não permitido"
        });
    }

    let usuario;

    try {
        const authorization = req.headers.authorization || "";

        if (!authorization.startsWith("Bearer ")) {
            throw new Error("Login necessário");
        }

        usuario = await admin.auth().verifyIdToken(
            authorization.slice(7)
        );

        if (!usuario.email || !usuario.email_verified) {
            throw new Error("Email não verificado");
        }

    } catch {
        return res.status(401).json({
            erro: "Faça login com uma conta verificada."
        });
    }

    const dados = req.body || {};
    const acao = dados.acao;

    try {

        if (acao === "cadastro") {

            await garantirCadastro(usuario);

            return res.json({ sucesso: true });
        }

        // INSCRIÇÃO NAS NOTIFICAÇÕES
        if (acao === "inscrever" || acao === "desinscrever") {

            const token = dados.token;

            if (
                typeof token !== "string" ||
                token.length < 20 ||
                token.length > 4096 ||
                /\s/.test(token)
            ) {
                return res.status(400).json({
                    erro: "Token inválido"
                });
            }

            const limiteRef = db.collection("limitesPush")
                .doc(usuario.uid);

            await db.runTransaction(async tx => {

                const limite = await tx.get(limiteRef);
                const agora = Date.now();

                if (
                    limite.exists &&
                    agora - limite.data().ultimo < 2000
                ) {
                    throw Object.assign(
                        new Error("Aguarde alguns segundos."),
                        { statusCode: 429 }
                    );
                }

                tx.set(limiteRef, { ultimo: agora });
            });

            let resultado;

            if (acao === "inscrever") {

                await garantirCadastro(usuario);

                resultado = await admin.messaging()
                    .subscribeToTopic(token, TOPICO);

            } else {

                resultado = await admin.messaging()
                    .unsubscribeFromTopic(token, TOPICO);
            }

            if (resultado.failureCount) {
                throw new Error("Não foi possível atualizar a inscrição.");
            }

            return res.json({ sucesso: true });
        }

        // PUBLICAÇÃO DO SERVIÇO

        if (acao === "reativar") {

    if (usuario.email !== "alessandrokonopacki@gmail.com") {

        return res.status(403).json({
            erro: "Acesso exclusivo do administrador."
        });
    }

    const id = dados.id;

    if (
        typeof id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(id)
    ) {
        return res.status(400).json({
            erro: "Anúncio inválido."
        });
    }

    const ref = db.collection("anuncios").doc(id);

    const anuncio = await db.runTransaction(async tx => {

        const registro = await tx.get(ref);

        if (!registro.exists) {
            throw Object.assign(
                new Error("Anúncio não encontrado."),
                { statusCode: 404 }
            );
        }

        const anterior = registro.data();

        const agora = Date.now();

        // Evita reativar e notificar duas vezes.
        if (
            anterior.status === "ativo" &&
            anterior.expiraEm?.toMillis() > agora
        ) {
            return null;
        }

        tx.update(ref, {

            status: "ativo",

            expiraEm: admin.firestore.Timestamp
                .fromMillis(agora + 86400000),

            "instagram.publicado": false,

            "instagram.status": "pendente"
        });

        return anterior;
    });

    if (!anuncio) {

        return res.json({
            sucesso: true,
            notificacao: "ja_processada"
        });
    }

    let notificacao = "aceita";

    try {

        await admin.messaging().send({

            topic: TOPICO,

            notification: {
                title: "Oportunidade disponível novamente!",
                body: "Um serviço foi reativado na Contrata. Confira!"
            },

            webpush: {

                notification: {
                    icon: `${SITE}/img/pwa/icon-192.png`
                },

                fcmOptions: {
                    link: `${SITE}/index.html#oportunidades`
                }
            }
        });

    } catch (erro) {

        console.error("Erro na notificação:", erro.code);

        notificacao = "falhou";
    }

    return res.json({
        sucesso: true,
        notificacao
    });
}
        if (acao === "publicar") {

            const nome = String(dados.nome || "").trim();
            const titulo = String(dados.titulo || "").trim();
            const descricao = String(dados.descricao || "").trim();

            let telefone = String(dados.telefone || "")
                .replace(/\D/g, "");

            if (
                telefone.startsWith("55") &&
                telefone.length >= 12
            ) {
                telefone = telefone.slice(2);
            }

            const categoria = dados.categoria;
            const cidade = dados.cidade;
            const id = dados.id;

            if (
                !nome || nome.length > 100 ||
                !titulo || titulo.length > 120 ||
                !descricao || descricao.length > 2000 ||
                !/^\d{10,11}$/.test(telefone) ||
                !CATEGORIAS.includes(categoria) ||
                !CIDADES.includes(cidade) ||
                typeof id !== "string" ||
                !/^[a-f0-9-]{36}$/i.test(id)
            ) {
                return res.status(400).json({
                    erro: "Confira os dados do anúncio."
                });
            }

            await garantirCadastro(usuario);

            const anuncioRef = db.collection("anuncios").doc(id);

            const publicacaoRef = db
                .collection("publicacoesUsuarios")
                .doc(id);

            const limiteRef = db
                .collection("limitesPublicacao")
                .doc(usuario.uid);

            const novo = await db.runTransaction(async tx => {

                const anterior = await tx.get(publicacaoRef);

                if (anterior.exists) {

                    if (anterior.data().uid !== usuario.uid) {
                        throw Object.assign(
                            new Error("Publicação inválida."),
                            { statusCode: 409 }
                        );
                    }

                    return false;
                }

                const limite = await tx.get(limiteRef);
                const agora = Date.now();
                const dia = new Date(agora)
                    .toISOString().slice(0, 10);

                const registro = limite.data() || {};

                const quantidade = registro.dia === dia
                    ? registro.quantidade || 0
                    : 0;

                if (
                    agora - (registro.ultimo || 0) < 60000 ||
                    quantidade >= 10
                ) {
                    throw Object.assign(
                        new Error("Limite de publicações atingido."),
                        { statusCode: 429 }
                    );
                }

                tx.create(anuncioRef, {
                    nome,
                    telefone,
                    categoria,
                    titulo,
                    descricao,
                    cidade,
                    status: "ativo",

                    instagram: {
                        status: "pendente",
                        publicado: false
                    },

                    criadoEm: admin.firestore.Timestamp
                        .fromMillis(agora),

                    expiraEm: admin.firestore.Timestamp
                        .fromMillis(agora + 86400000)
                });

                tx.create(publicacaoRef, {
                    uid: usuario.uid,
                    anuncioId: id,
                    criadoEm: admin.firestore.Timestamp
                        .fromMillis(agora)
                });

                tx.set(limiteRef, {
                    dia,
                    ultimo: agora,
                    quantidade: quantidade + 1
                });

                return true;
            });

            let notificacao = "ja_processada";

            if (novo) {

                try {

                    await admin.messaging().send({

                        topic: TOPICO,

                        notification: {
                            title: "Nova oportunidade na Contrata!",
                            body: `${categoria} em ${cidade}. Confira!`
                        },

                        webpush: {
                            notification: {
                                icon: `${SITE}/img/pwa/icon-192.png`,
                                tag: `servico-${id}`
                            },
                            fcmOptions: {
                                link: `${SITE}/index.html#oportunidades`
                            }
                        }
                    });

                    notificacao = "aceita";

                } catch (erro) {

                    console.error(
                        "Falha no envio da notificação:",
                        erro.code
                    );

                    notificacao = "falhou";
                }
            }

            return res.json({
                sucesso: true,
                notificacao
            });
        }

        return res.status(400).json({
            erro: "Ação inválida"
        });

    } catch (erro) {

        console.error("Falha na API Contrata:", erro.code);

        return res.status(erro.statusCode || 500).json({
            erro: erro.statusCode
                ? erro.message
                : "Não foi possível concluir a operação."
        });
    }
}