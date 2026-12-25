import { useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
let installEvent: any;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  window.dispatchEvent(new Event("studio-install-ready"));
});
export function PWA() {
  const [message, M] = useState("");
  const {
    offlineReady: [offline],
    needRefresh: [update],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError: (e) => M("Falha no modo offline: " + String(e)),
  });
  return (
    <div className="inline">
      <small>
        {offline ? "Pronto para uso offline" : "Preparando recursos offline…"}
      </small>
      <button
        onClick={async () => {
          if (installEvent) {
            await installEvent.prompt();
            installEvent = undefined;
          } else
            M(
              "No Chrome, use o menu de instalação na barra de endereço. O modo offline estará disponível após o carregamento dos recursos.",
            );
        }}
      >
        Instalar aplicativo
      </button>
      {update && (
        <button
          onClick={() => {
            if (
              confirm(
                "Salvar scripts e finalizar transações antes de recarregar a atualização. Recarregar agora?",
              )
            )
              void updateServiceWorker(true);
          }}
        >
          Atualizar aplicativo
        </button>
      )}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
