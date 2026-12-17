import { MODE_SLUGS } from "./paths";
import { LANGS } from "./text";

/**
 * Runs before the first paint. Applies the saved colour theme, so a reload does not flash
 * the default one (key and names as in src/client/theme.ts). And at an address without a
 * language, which is English, someone who picked another language here before goes on to that
 * language's address for the same page (key as in src/client/lang.ts), and someone who has
 * picked none goes on to the one their browser asks for (as matchLang in src/i18n/text.ts);
 * an address that names its language is left as it is.
 */
export const BEFORE_PAINT =
  '(function(){try{var d=document.documentElement,s=localStorage;' +
  'var t=s.getItem("airport24h.theme");if(["sign","radar","terminal","paper"].indexOf(t)>=0)d.setAttribute("data-theme",t);' +
  'var l=s.getItem("airport24h.lang");' +
  'if(!l){var n=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""];' +
  'for(var i=0;i<n.length&&!l;i++){var g=String(n[i]).toLowerCase(),p=g.split("-")[0];' +
  'if(p==="zh")l=/hant|-(tw|hk|mo)\\b/.test(g)?"zh-Hant":"zh-Hans";' +
  `else if(${JSON.stringify(LANGS)}.indexOf(p)>=0)l=p}}` +
  `var m=location.pathname.match(/^\\/(${MODE_SLUGS.join("|")})?\\/?$/);` +
  `if(m&&${JSON.stringify(LANGS.filter((l) => l !== "en"))}.indexOf(l)>=0)` +
  '{d.style.visibility="hidden";location.replace("/"+l.toLowerCase()+(m[1]?"/"+m[1]:"")+location.search+location.hash)}' +
  "}catch(e){}})()";
