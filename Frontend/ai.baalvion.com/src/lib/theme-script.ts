// Runs before paint so a dark-mode visitor never sees a light flash.
export const themeScript = `(function(){try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark');}catch(e){}})();`;
