let conviteInstalacao = null;

const container = document.getElementById("instalar-app");
const botao = document.getElementById("btnInstalarContrata");
const ajuda = document.getElementById("ajudaInstalacao");

function instalado() {
    return window.matchMedia(
        "(display-mode: standalone)"
    ).matches || navigator.standalone === true;
}

if (container && window.isSecureContext && !instalado()) {
    container.hidden = false;
}

window.addEventListener("beforeinstallprompt", event => {
    if (!botao) return;

    event.preventDefault();
    conviteInstalacao = event;
});

if (botao) {
    botao.addEventListener("click", async () => {
        if (conviteInstalacao) {
            const convite = conviteInstalacao;
            conviteInstalacao = null;

            try {
                await convite.prompt();
                await convite.userChoice;
            } catch (erro) {
                console.warn("Instalação indisponível", erro);
            }

            return;
        }

        const ios = /iPhone|iPad|iPod/i.test(
            navigator.userAgent
        ) || (
            navigator.platform === "MacIntel" &&
            navigator.maxTouchPoints > 1
        );

        if (ios) {
            ajuda.textContent =
                "No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.";
        } else {
            ajuda.textContent =
                "Abra o menu do navegador e procure Instalar aplicativo ou Adicionar à tela inicial.";
        }

        ajuda.hidden = false;
    });
}

window.addEventListener("appinstalled", () => {
    conviteInstalacao = null;

    if (container) {
        container.hidden = true;
    }
});

if (
    window.isSecureContext &&
    "serviceWorker" in navigator
) {
    navigator.serviceWorker
        .register("./sw.js", {
            updateViaCache: "none"
        })
        .catch(console.error);
}