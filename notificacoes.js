import { auth } from "./firebase.js";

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
const campoToken = document.getElementById("tokenTestePush");

async function iniciar() {

    if (!(await isSupported())) {
        status.textContent =
            "Este navegador não suporta notificações push.";
        return;
    }

    const messaging = getMessaging(auth.app);

    ativar.disabled = false;
    desativar.disabled = false;

    ativar.onclick = async () => {

        try {

            const permissao =
                await Notification.requestPermission();

            if (permissao !== "granted") {
                status.textContent =
                    "Permissão não concedida.";
                return;
            }

            const registro = await navigator.serviceWorker.ready;

            const token = await getToken(messaging, {
                vapidKey: VAPID_KEY,
                serviceWorkerRegistration: registro
            });

            if (!token) {
                throw new Error("Token não encontrado");
            }

            status.textContent =
                "Notificações ativadas com sucesso!";

            if (new URLSearchParams(location.search)
                .get("testePush") === "1") {

                campoToken.hidden = false;
                campoToken.value = token;
            }

        } catch (erro) {
            console.error(erro);

            status.textContent =
                "Erro ao ativar notificações.";
        }
    };

    desativar.onclick = async () => {

        try {
            await deleteToken(messaging);
            status.textContent = "Notificações desativadas.";
            campoToken.value = "";
            campoToken.hidden = true;

        } catch (erro) {
            console.error(erro);
            status.textContent =
                "Erro ao desativar notificações.";
        }
    };

    onMessage(messaging, payload => {

        status.textContent =
            (payload.notification?.title || "Nova notificação") +
            ": " +
            (payload.notification?.body || "");

    });
}

iniciar().catch(console.error);