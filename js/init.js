// Sayfa çizilmeden önce kayıtlı temayı uygular; böylece renkler açılışta yanıp sönmez.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* gizli mod */ } },
};

document.documentElement.classList.add('js');
document.documentElement.dataset.theme =
  store.get('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
