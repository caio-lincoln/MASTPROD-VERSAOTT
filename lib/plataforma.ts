/**
 * Modo de uso da plataforma.
 *
 * ESCRITORIO_UNICO = true: a plataforma é fechada e usada só pela equipe da MASTPROD
 * (hoje, o Caio como administrador e o Eng. Ronaldo). Todo usuário ativo vê todas as
 * empresas; o perfil de administrador serve só para criar, alterar e desativar usuários.
 * Não existe cadastro público: contas só são criadas por um administrador.
 *
 * Para abrir acesso a clientes no futuro, troque para false: aí o usuário comum volta a
 * ver apenas as empresas marcadas para ele na tela de usuários.
 */
export const ESCRITORIO_UNICO = true
