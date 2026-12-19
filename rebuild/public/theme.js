try {
  const pref = localStorage.getItem('electric.theme') || localStorage.getItem('palong-palo.theme')
  document.documentElement.dataset.theme = ['light','dark','system'].includes(pref) ? pref : 'dark'
} catch { document.documentElement.dataset.theme = 'dark' }
