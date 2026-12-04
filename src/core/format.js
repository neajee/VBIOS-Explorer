export const hex=(n,w=4)=>'0x'+Number(n).toString(16).toUpperCase().padStart(w,'0');
export const MAX_ROM_SIZE=32*1024*1024;
export const PAGE_SIZE=1024;
export function validSize(n){return Number.isSafeInteger(n)&&n>0&&n<=MAX_ROM_SIZE;}
