// O dia do limite grátis do banco (22/12/2026): ele zera à meia-noite da Califórnia (4h ou 5h em Brasília), não à meia-noite
// daqui. O app e os robôs do GitHub usam este mesmo dia para somar as leituras.
export const LIMITE_DIA = 50000;
export const LIMITE_AVISO = 35000; // daqui para cima o app avisa os administradores
export const diaDoLimite = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(agora);
