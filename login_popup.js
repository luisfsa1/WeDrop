document.addEventListener('DOMContentLoaded', () => {
  const btnLogin = document.getElementById('btn-login');
  const btnRegister = document.getElementById('btn-register');
  const emailInput = document.getElementById('email-input');
  const passwordInput = document.getElementById('password-input');
  const togglePasswordBtn = document.getElementById('toggle-password');
  const confirmPasswordContainer = document.getElementById('confirm-password-container');
  const confirmPasswordInput = document.getElementById('confirm-password-input');
  const status = document.getElementById('status');
  const linkRegister = document.getElementById('link-register');
  const linkForgot = document.getElementById('link-forgot');
  const authLinks = document.getElementById('auth-links');
  const formTitle = document.getElementById('form-title');
  const registerLinks = document.getElementById('register-links');
  const linkBackLogin = document.getElementById('link-back-login');

  const showRegisterScreen = () => {
    formTitle.textContent = "Crie sua conta para começar.";
    confirmPasswordContainer.style.display = 'block';
    btnRegister.style.display = 'block';
    btnLogin.style.display = 'none';
    authLinks.style.display = 'none';
    registerLinks.style.display = 'block';
  };

  const showLoginScreen = () => {
    formTitle.textContent = "Informe seus dados para entrar.";
    confirmPasswordContainer.style.display = 'none';
    btnRegister.style.display = 'none';
    btnLogin.style.display = 'block';
    authLinks.style.display = 'block';
    registerLinks.style.display = 'none';
  };

  // --- UI Logic ---
  linkRegister.addEventListener('click', (e) => {
    e.preventDefault();
    showRegisterScreen();
  });

  linkBackLogin.addEventListener('click', (e) => {
    e.preventDefault();
    showLoginScreen();
  });

  linkForgot.addEventListener('click', (e) => {
    e.preventDefault();
    status.textContent = "Funcionalidade ainda não implementada.";
  });

  togglePasswordBtn.addEventListener('click', () => {
    const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
    passwordInput.setAttribute('type', type);
    togglePasswordBtn.textContent = type === 'password' ? '👁️' : '🙈';
  });

  // --- Button Handlers ---

  btnLogin.addEventListener('click', async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      status.textContent = "Por favor, informe e-mail e senha.";
      return;
    }

    if (!/\S+@\S+\.\S+/.test(email)) {
      status.textContent = "Por favor, informe um e-mail válido.";
      return;
    }

    status.textContent = "Entrando...";
    status.style.color = '#666';

    try {
      const passwordHash = await hashPassword(password);
      await loginUser(email, passwordHash); // Função do aws_helper.js

      status.style.color = "green";
      status.textContent = "Login realizado com sucesso!";

      chrome.storage.local.set({ UpDropEmail: email }, () => {
        setTimeout(() => window.close(), 1000);
      });
    } catch (error) {
      status.style.color = '#d93025';
      status.textContent = `Erro: ${error.message}`;
    }
  });

  btnRegister.addEventListener('click', async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    // Validações
    if (!email || !password || !confirmPassword) {
      status.textContent = "Todos os campos são obrigatórios.";
      return;
    }
    if (password !== confirmPassword) {
      status.textContent = "As senhas não coincidem.";
      return;
    }
    if (password.length < 6) {
      status.textContent = "A senha deve ter no mínimo 6 caracteres.";
      return;
    }

    status.textContent = "Cadastrando...";
    status.style.color = '#666';

    try {
      const passwordHash = await hashPassword(password);
      await registerUser(email, passwordHash); // Função do aws_helper.js

      status.style.color = "green";
      status.textContent = "Usuário cadastrado com sucesso! Faça o login.";

      // Salva o e-mail para o fluxo principal da extensão
    chrome.storage.local.set({ UpDropEmail: email }, () => {
        setTimeout(() => window.close(), 2000);
    });
    } catch (error) {
      status.style.color = '#d93025';
      status.textContent = `Erro: ${error.message}`;
    }
  });

  // Verifica se deve abrir diretamente no cadastro
  if (new URLSearchParams(window.location.search).get('view') === 'register') {
    showRegisterScreen();
  }
});