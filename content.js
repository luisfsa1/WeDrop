/**
 * Função principal para localizar SKUs e adicionar indicadores
 */
function checkAndTagSkus() {
  chrome.storage.local.get(['mlRegisteredProducts'], (result) => {
    const registered = result.mlRegisteredProducts || [];
    
    // Se não houver produtos cadastrados, não faz nada
    if (registered.length === 0) return;

    // Função auxiliar para contar ocorrências de um SKU
    const getSkuCount = (sku) => registered.filter(item => item.sku === sku).length;

    // Utiliza TreeWalker para encontrar nós de texto contendo "SKU:"
    // Isso é mais eficiente e preciso do que regex no innerHTML
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );

    const textNodes = [];
    let node;
    while (node = walker.nextNode()) {
      if (node.nodeValue.includes('SKU:')) {
        textNodes.push(node);
      }
    }

    textNodes.forEach(textNode => {
      const parent = textNode.parentElement;
      
      // Evita processar o mesmo elemento mais de uma vez
      if (!parent || parent.hasAttribute('data-wedrop-tagged')) return;

      let sku = null;
      const url = window.location.href;
      // Verifica se é uma página de catálogo (considerando variações de idioma/typo)
      const isCatalog = url.includes('/catalog') || url.includes('/catalogo');
      const hasQuery = url.includes('?');

      if (isCatalog) {
        if (hasQuery) {
          // Caso 1: URL com /catalog/ e ? -> SKU é o texto do elemento pai
          // Removemos o prefixo "SKU:" para obter apenas o código
          sku = parent.textContent.replace(/SKU:\s*/i, '').trim();
        } else {
          // Caso 2: URL com /catalog/ e SEM ? -> SKU termina antes de "|"
          const match = textNode.nodeValue.match(/SKU:\s*([^|]+)/i);
          if (match && match[1]) sku = match[1].trim();
        }
      } else {
        // Fallback: Lógica original para outras páginas
        const match = textNode.nodeValue.match(/SKU:\s*([A-Za-z0-9\-\.]+)/i);
        if (match && match[1]) sku = match[1].trim();
      }
      
      if (sku) {
        const count = getSkuCount(sku);

        if (count > 0) {
          // Cria o elemento visual discreto
          const badge = document.createElement('span');
          badge.textContent = `ML : ${count}`;
          badge.style.backgroundColor = '#ffeb3b'; // Fundo amarelo
          badge.style.color = '#333';
          badge.style.borderRadius = '12px'; // Bordas arredondadas
          badge.style.padding = '2px 8px';
          badge.style.marginLeft = '8px';
          badge.style.fontSize = '12px';
          badge.style.fontWeight = 'bold';
          badge.style.border = '1px solid #e6c200';
          badge.style.display = 'inline-block';
          badge.style.verticalAlign = 'middle';
          badge.title = `Este SKU possui ${count} registro(s) no histórico.`;

          // Insere o badge logo após o nó de texto encontrado
          if (textNode.nextSibling) {
            parent.insertBefore(badge, textNode.nextSibling);
          } else {
            parent.appendChild(badge);
          }

          // Marca o elemento pai como processado
          parent.setAttribute('data-wedrop-tagged', 'true');
        }
      }
    });
  });
}

// Executa ao carregar a página
checkAndTagSkus();

// Observa mudanças no DOM para suportar carregamento dinâmico (SPA / Ajax)
let debounceTimer;
const observer = new MutationObserver((mutations) => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    checkAndTagSkus();
  }, 1000); // Aguarda 1s após a última mudança para executar
});


observer.observe(document.body, {
  childList: true,
  subtree: true
});