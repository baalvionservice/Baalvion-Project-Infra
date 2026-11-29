// Runs before paint so a light-mode visitor never sees a dark flash.
export const themeScript = `(function(){try{var t=localStorage.getItem('theme');if(t==='light')document.documentElement.classList.add('light');}catch(e){}})();`;
