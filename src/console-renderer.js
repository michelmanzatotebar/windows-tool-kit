document.addEventListener("DOMContentLoaded", () => {
    const runner = window.batRunner;
    const output = document.getElementById("console-output");
    const inputForm = document.getElementById("console-input-form");
    const input = document.getElementById("console-input");
    const sendButton = inputForm.querySelector('button[type="submit"]');
    const cancelButton = document.getElementById("console-cancel");
    const status = document.getElementById("console-status");
    const processLabel = document.getElementById("console-process");
    let running = false;

    function append(text, className = "") {
        const line = document.createElement("p");
        if (className) line.className = className;
        line.textContent = text;
        output.append(line);
        output.scrollTop = output.scrollHeight;
    }

    runner.onOutput((item) => {
        append(item.text, item.stream === "stderr" ? "stderr" : "");
        if (running && /(?:digite|informe|selecione|escolha|pressione|(?:sua|uma) resposta|continuar\?)/i.test(item.text)) {
            input.disabled = false;
            sendButton.disabled = false;
            input.placeholder = "Digite a resposta solicitada pelo script...";
            input.focus();
        }
    });

    runner.onConsoleState((state) => {
        running = state.running;
        processLabel.textContent = running ? `Executando ${state.name}` : "Aguardando execução";
        status.textContent = running ? "EXECUTANDO" : "PRONTO";
        cancelButton.hidden = !running || state.nonCancellable;
        input.disabled = true;
        sendButton.disabled = true;
        if (!running) input.placeholder = "Aguardando solicitação de resposta...";
    });

    inputForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!running || input.disabled) return;
        append(`> ${input.value}`);
        runner.sendInput(input.value);
        input.value = "";
        input.focus();
    });

    cancelButton.addEventListener("click", async () => {
        cancelButton.disabled = true;
        try { await runner.cancel(); }
        catch (error) { append(`Falha ao cancelar: ${error.message}`, "stderr"); }
        finally { cancelButton.disabled = false; }
    });

    document.querySelectorAll("[data-window-action]").forEach((button) => {
        button.addEventListener("click", () => runner.consoleWindowAction(button.dataset.windowAction));
    });
});
