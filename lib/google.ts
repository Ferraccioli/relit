/** Entrar com o Google só aparece quando as credenciais do projeto estão configuradas. */
export const googleLigado = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
