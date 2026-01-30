document.addEventListener('DOMContentLoaded', () => {
  const btnCatalog = document.getElementById('btn-catalog');
  const btnConfig = document.getElementById('btn-config');
  const btnStock = document.getElementById('btn-stock');
  const btnPrice = document.getElementById('btn-price');
  const btnPlans = document.getElementById('btn-plans');
  const btnLogout = document.getElementById('btn-logout');

  const navigateTo = (path, mode) => {
    const baseUrl = 'https://dash.wedrop.com.br';
    const url = `${baseUrl}${path}`;
    
    const doNav = () => {
      chrome.tabs.update(undefined, { url: url });
      window.close();
    };

    if (mode) chrome.storage.local.set({ activePopupMode: mode }, doNav);
    else chrome.storage.local.remove('activePopupMode', doNav);
  };

  btnCatalog.addEventListener('click', () => navigateTo('/catalog'));
  btnStock.addEventListener('click', () => navigateTo('/my_items', 'stock'));
  btnPrice.addEventListener('click', () => navigateTo('/my_items', 'price'));
  
  // Assumindo rotas padrão para Configurações e Planos
  btnConfig.addEventListener('click', () => navigateTo('/config')); 
  btnPlans.addEventListener('click', () => navigateTo('/plans'));

  if (btnLogout) {
    btnLogout.addEventListener('click', () => {
      chrome.storage.local.remove('UpDropEmail', () => {
        // Redireciona para login ou recarrega a extensão
        window.close();
      });
    });
  }
});