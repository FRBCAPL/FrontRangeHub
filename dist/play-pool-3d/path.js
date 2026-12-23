// Keep the live sample immediately before and after each change of direction.
// Between events felt drag changes speed but preserves heading.
export function corners(path){
 return path.filter((p,i)=>i===0||i===path.length-1||p[2]||path[i-1][2]||path[i+1][2])
}
