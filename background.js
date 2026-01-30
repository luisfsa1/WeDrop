// [DEBUG] Força atualização do arquivo e loga o horário de início
console.log(`[UpDrop] Service Worker carregado: ${new Date().toISOString()}`);

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    handleTabUrl(tabId, tab.url);
  }
});

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const tab = await chrome.tabs.get(activeInfo.tabId);
  if (tab.url) {
    handleTabUrl(activeInfo.tabId, tab.url);
  }
});

// Função auxiliar para verificar login (Config ou Storage)
async function getUpDropEmail() {
  // 1. Verifica Storage (prioridade caso o usuário tenha feito login)
  const stored = await chrome.storage.local.get(['UpDropEmail']);
  if (stored.UpDropEmail) return stored.UpDropEmail;

  // 2. Verifica wdConfig.json
  try {
    // Adicionado { cache: 'no-store' } para evitar ler versão antiga durante debug
    const response = await fetch(chrome.runtime.getURL('wdConfig.json'), { cache: 'no-store' });
    const config = await response.json();
    return config.UpDropEmail || "";
  } catch (e) {
    console.error("Erro ao ler config:", e);
    return "";
  }
}

async function handleTabUrl(tabId, url) {
  // Verifica se o usuário possui e-mail configurado
  const email = await getUpDropEmail();
  console.log(`[UpDrop] Verificando Tab ${tabId}. Email configurado: '${email}'`);
  
  if (!email) {
    console.log(`[UpDrop] Email ausente. Definindo popup de Login para Tab ${tabId}`);
    // Se não tiver e-mail, força o popup de login
    chrome.action.setPopup({ tabId: tabId, popup: 'login_popup.html' });
    return;
  }

  // Verifica se começa com a URL base e termina com números
  // O regex \d+$ garante que termina com números
  const pattern = /^https:\/\/dash\.wedrop\.com\.br\/catalog\/\d+$/;
  const stockPattern = /^https:\/\/dash\.wedrop\.com\.br\/my_items/;
  // Regex para a lista de catálogo (sem ID de produto no final)
  const catalogPattern = /^https:\/\/dash\.wedrop\.com\.br\/catalog\/?(\?.*)?$/;
  
  // Se corresponder ao padrão E NÃO tiver '?', abre o novo popup
  if (pattern.test(url) && !url.includes('?')) {
    chrome.action.setPopup({ tabId: tabId, popup: 'product_popup.html' });
  } else if (stockPattern.test(url)) {
    const { activePopupMode } = await chrome.storage.local.get(['activePopupMode']);
    if (activePopupMode === 'price') {
      chrome.action.setPopup({ tabId: tabId, popup: 'price_popup.html' });
    } else {
      chrome.action.setPopup({ tabId: tabId, popup: 'stock_popup.html' });
    }
  } else if (catalogPattern.test(url)) {
    chrome.action.setPopup({ tabId: tabId, popup: 'popup.html' });
  } else {
    // Caso contrário, abre o menu principal
    chrome.action.setPopup({ tabId: tabId, popup: 'menu_popup.html' });
  }
}

// Monitora mudanças no storage para atualizar o popup da aba ativa imediatamente após o login
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.UpDropEmail) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && tabs[0].url) {
        handleTabUrl(tabs[0].id, tabs[0].url);
      }
    });
  }
});

// Inicialização: Atualiza todas as abas para garantir o estado correto,
// evitando problemas de foco (ex: DevTools) que impedem a detecção da janela atual.
chrome.tabs.query({}, (tabs) => {
  for (const tab of tabs) {
    if (tab.id && tab.url) {
      handleTabUrl(tab.id, tab.url);
    }
  }
});