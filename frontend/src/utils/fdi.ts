function arch(right:number,left:number,n:number){
 return Array.from({length:2*n},(_,i)=>i<n?right*10+n-i:left*10+i-n+1)
}
export const rows=[arch(1,2,8),arch(4,3,8),arch(5,6,5),arch(8,7,5)]
export const validFdi=(n:number)=>rows.some(row=>row.includes(n))
export const allowed=(kind:string,granularity:string)=>!['gingivitis','periodontitis'].includes(kind)||granularity!=='whole_tooth'
