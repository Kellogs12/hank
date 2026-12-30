// "INFO: [ Class ] message" on the console: the terminal from the main process, DevTools from the page
const line = (level: string, message: string, className?: string) => `${level}: ${className ? `[ ${className} ] ` : ""}${message}`;

export const getLogger = (className?: string) => ({
    info: (message: string) => console.log(line("INFO", message, className)),
    error: (message: string) => console.error(line("ERROR", message, className)),
    warn: (message: string) => console.warn(line("WARN", message, className)),
});

export default getLogger();
