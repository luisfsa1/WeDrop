/**
 * Gera um hash SHA-256 de uma string (senha).
 * Utiliza a Web Crypto API, que é segura e assíncrona.
 * @param {string} password A senha em texto plano.
 * @returns {Promise<string>} O hash da senha em formato hexadecimal.
 */
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}