// Original vector landscapes for the sample library. Deterministic at any size.
export function landscape(scene, width, height) {
  const palettes = [
    ['#385984','#f9cb93','#f48a69','#43708a','#162f48','#101f33','#fff3cb'],
    ['#182844','#6a819f','#ecc4aa','#395677','#152d4b','#0d2038','#ffe5bc'],
    ['#709eac','#f4e7c3','#eece99','#337e80','#194657','#143442','#fff4d9'],
    ['#452e59','#e87969','#ffbd61','#944257','#43294a','#201e38','#ffe19b'],
    ['#547993','#b7d4d8','#e7e9e4','#477386','#245262','#10303e','#faf5db'],
    ['#d47a61','#fbb67a','#ffdb9e','#9f6556','#56374b','#2e2436','#fff3c9'],
    ['#213768','#7778ab','#f5b390','#62537e','#34315c','#171c37','#fae5cb'],
    ['#549599','#ecd9ac','#f0a473','#447477','#184e56','#0f333f','#fff2ca']
  ]
  const [sky, haze, rim, water, hill, ink, light] = palettes[scene]
  let seed = 317 + scene
  const rand = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296)
  const w = 1000 * width / height, shore = 621, sea = scene < 4
  const sun = w * [0.28,0.68,0.46,0.72,0.29,0.66,0.48,0.36][scene]
  const grad = (id, a, b, c) => '<linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="'+a+'"/><stop offset=".68" stop-color="'+b+'"/><stop offset="1" stop-color="'+c+'"/></linearGradient>'
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+w+' 1000"><defs>'+grad('s',sky,haze,rim)+grad('w',water,hill,ink)+'</defs>'
  const rect = (x,y,a,b,c,o=1) => svg+='<rect x="'+x+'" y="'+y+'" width="'+a+'" height="'+b+'" fill="'+c+'" opacity="'+o+'"/>'
  const path = (d,c,o=1) => svg+='<path d="M'+d+'" fill="'+c+'" opacity="'+o+'"/>'
  const circle = (x,y,r,c,o=1) => svg+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" opacity="'+o+'"/>'
  rect(0,0,w,shore,'url(#s)')
  const y = [366,245,315,451,305,371,271,240][scene]
  for(let i=1;i<=10;i++)circle(sun,y,81+i*12,light,.022)
  circle(sun,y,scene===1?46:82,light)
  if(scene===1||scene===6)for(let i=0;i<165;i++)circle(w*rand(),rand()*330,rand()*1.8,light,rand())
  for(let i=0;i<39;i++){
    const x = w*rand(), cy = 136+390*rand(), r = w*(.02+.17*rand())
    path(x+' '+cy+'q'+r+' -15 '+2*r+' -9l-'+r+' 8z',light,.07+rand()*.32)
  }
  for(let n=0;n<4;n++){
    let d='-2 '+shore
    const phi = rand()*7
    for(let x=-2;x<w+10;x+=8){
      const rough = Math.sin(phi+x/132)*58+Math.sin(x/35+phi)*14+Math.cos(x/14)*5+rand()*11
      const v=(sea?483:331)+n*(sea?42:80)+rough+(sea?40:-32)*Math.sin(x/w*Math.PI)
      d+='L'+x+' '+v
    }
    path(d+'V625H0Z',n%2?hill:water,.19+n*.14)
  }
  rect(0,shore,w,380,'url(#w)')
  for(let i=0;i<885;i++){
    const x=w*rand(), v=rand(), len=(6+64*v)*rand()
    rect(x,shore+v*380,len,rand()*2+1,Math.abs(x-sun)<(14+120*v)*rand()?light:(i%3?haze:ink),rand()*.29)
  }
  for(let i=0;i<92;i++){
    const t=rand()
    rect(sun+(rand()-.5)*t*220-18,shore+t*296,6+rand()*54,1+rand()*3,light,.8-t*.65)
  }
  const left=sun>w/2
  svg+='<g transform="'+(left?'translate('+w+' 0) scale(-1 1)':'translate(0 0)')+'">'
  let a=w*.74
  if(sea){
    path(w+' 495L'+a+' 538l-63 58 -71 39 -48 38H'+w+'Z',hill)
    path(w+' 556L'+a+' 558l-28 54 -49 16 -37 51H'+w+'Z',ink)
    svg+='<g transform="translate('+a+' 550)">'
    path('-39 0L-21 -204H21L39 0Z',light)
    path('4 0L4 -204H21L39 0Z',haze)
    for(const v of [-164,-83])path((-35-v*.072)+' '+v+'h'+(70+v*.144)+'l4 38h-'+(78+v*.144)+'Z','#bb513e')
    rect(-34,-214,68,12,ink);rect(-23,-249,46,35,ink)
    rect(-16,-244,32,25,'#ffd37f');path('-31 -249L0 -275L31 -249Z',ink)
    rect(-5,-120,10,19,ink);rect(-9,-33,18,33,ink)
    circle(0,-231,36,light,.15);circle(0,-231,8,light)
    svg+='</g>'
    const b=w*.35
    path(b+' 706v-81l-35 81z',light);path((b+5)+' 706v-61l27 61z',haze)
    path((b-40)+' 710h80l-13 11h-52z',ink)
    for(let i=0;i<5;i++)path((w*.36+i*36)+' '+(289+rand()*70)+'q9 -1 13 5q7 -9 17 -6q-11 3 -17 10Z',ink,.76)
  }else{
    for(let side=0;side<2;side++){
      svg+='<g transform="'+(side?'translate('+w+' 0) scale(-1 1)':'translate(0 0)')+'">'
      const edge=w*(side?.34:.6)
      path('0 495L'+edge+' 696H0Z',hill)
      for(let i=0;i<120;i++){
        const x=rand()*edge, base=519+174*x/edge, h=(.3+rand())*(140-119*x/edge)
        path(x+' '+(base-h)+'l-'+h*.26+' '+h+'h'+h*.52+'Z',hill)
      }
      svg+='</g>'
    }
    rect(a-44,624,88,52,ink);path((a-60)+' 624l60 -44 60 44Z',rim)
    for(let j=-1;j<=1;j++)rect(a+24*j-6,640,12,16,light)
  }
  path('0 828Q'+w*.12+' 836 '+w*.28+' 935L'+w*.45+' 1000H0Z',ink)
  path(w+' 793L'+w*.79+' 887L'+w*.58+' 1000H'+w+'Z',ink)
  return Buffer.from(svg+'</g></svg>')
}
