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

/**
 * NOVOS_USUARIOS_BLOQUEADOS = true: ninguém cria contas novas, nem os administradores.
 * As contas da equipe já existem (caiolncoln@gmail.com e mastprodeng@gmail.com); continua
 * sendo possível editar, trocar senha e desativar. Para liberar, troque para false.
 */
export const NOVOS_USUARIOS_BLOQUEADOS = true
