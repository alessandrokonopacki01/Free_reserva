import { auth } from "./firebase.js";

import {
    GoogleAuthProvider,
    signInWithPopup
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getMessaging,
    getToken,
    deleteToken,
    isSupported,
    onMessage
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging.js";

const VAPID_KEY =
    "BOpbNHAXLmVjX_vMCmUdh71JNffHuEt_vZXA5AI4SAcAlIX3vk3R7WQt4OGfJP4BALL3J4Z0zGEyQLoem1NqnRI";

const ativar = document.getElementById("btnAtivarNotificacoes");

const desativar = document.getElementById("btnDesativarNotificacoes");

const status = document.getElementById("statusNotificacoes");

async function chamarAPI(dados) {

    const idToken = await auth.currentUser.getIdToken();

    const resposta = await fetch("/api/contrata", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify(dados)
    });

    const resultado = await resposta.json();

    if (!resposta.ok) {
        throw new Error(resultado.erro);
    }
}

async function iniciar() {

    if (!(await isSupported())) {

        status.textContent =
            "Notificações não disponíveis neste navegador.";

        return;
    }

    await auth.authStateReady();

    const messaging = getMessaging(auth.app);

    ativar.disabled = false;
    desativar.disabled = false;

    async function obterToken() {

        return getToken(messaging, {

            vapidKey: VAPID_KEY,

            serviceWorkerRegistration:
                await navigator.serviceWorker.ready

        });
    }

    ativar.onclick = async () => {

        ativar.disabled = true;

        try {

            if (!auth.currentUser) {

                await signInWithPopup(
                    auth,
                    new GoogleAuthProvider()
                );

                await chamarAPI({
                    acao: "cadastro"
                });

                status.textContent =
                    "Login realizado. Toque novamente para ativar.";

                return;
            }

            const permissao =
                await Notification.requestPermission();

            if (permissao !== "granted") {

                status.textContent =
                    "Permissão não concedida.";

                return;
            }

            const token = await obterToken();

            await chamarAPI({
                acao: "inscrever",
                token
            });

            status.textContent =
                "Notificações de novos serviços ativadas!";

        } catch (erro) {

            console.error(erro);

            status.textContent =
                "Erro ao ativar notificações.";

        } finally {

            ativar.disabled = false;
        }
    };

    desativar.onclick = async () => {

        desativar.disabled = true;

        try {

            if (
                auth.currentUser &&
                Notification.permission === "granted"
            ) {
                try {

                    const token = await obterToken();

                    await chamarAPI({
                        acao: "desinscrever",
                        token
                    });

                } catch (erro) {
                    console.warn("Falha ao remover inscrição.");
                }
            }

            await deleteToken(messaging);

            status.textContent =
                "Notificações desativadas.";

        } catch (erro) {

            status.textContent =
                "Erro ao desativar notificações.";

        } finally {

            desativar.disabled = false;
        }
    };

    onMessage(messaging, payload => {

        status.textContent =
            (payload.notification?.title || "Novo aviso") +
            ": " +
            (payload.notification?.body || "");
    });
}

iniciar().catch(console.error);