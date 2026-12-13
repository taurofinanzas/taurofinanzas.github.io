try { document.documentElement.dataset.t = localStorage.getItem('fin_tema') || ''; if (localStorage.getItem('fin_big')) document.documentElement.classList.add('big'); } catch {}
