// WebGL2 の描画。背景（呼吸する等高線）と、カード・パックの箔。
const GLSL_COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
out vec4 O;
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h21(p);return vec2(n,h21(p+n+7.7));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
// 角度方向に一周でつながるノイズ（k は一周のマス数。整数）
float pn(float a,float k,float y){float x=(a/6.2831853+.5)*k,i=floor(x),j=floor(y);vec2 f=vec2(x-i,y-j);f=f*f*(3.-2.*f);float i0=mod(i,k),i1=mod(i+1.,k);
  return mix(mix(h21(vec2(i0,j)),h21(vec2(i1,j)),f.x),mix(h21(vec2(i0,j+1.)),h21(vec2(i1,j+1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
// 玉虫色：緑→青→ライラック→ピンクを一周
vec3 irid(float t){t=fract(t)*4.;
  vec3 g=vec3(.16,1.,.58),b=vec3(.10,.36,1.),l=vec3(.68,.55,1.),k=vec3(1.,.30,.72);
  float f=smoothstep(0.,1.,fract(t));int i=int(t);
  return i==0?mix(g,b,f):i==1?mix(b,l,f):i==2?mix(l,k,f):mix(k,g,f);}
// ひび：最寄りの境界までの距離とセル番号
vec3 voro(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr;float md=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
  float m=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)-f;
    if(dot(mr-r,mr-r)>1e-4)m=min(m,dot(.5*(mr+r),normalize(r-mr)));}
  return vec3(m,n+mg);}
`;

const BG_FS = GLSL_COMMON + `
uniform vec2 R; uniform float T,E,H,CA,W,X,F,CY; uniform vec3 P,C; uniform int M; uniform vec4 V;
vec3 hue(float t){return mix(irid(t),C*(.86+.26*sin(t*6.2831853*2.)),CA);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float bx(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
float torii(vec2 u){float d=bx(vec2(abs(u.x)-.60-.05*(.7-u.y)*.5,u.y+.25),vec2(.062,.95));d=min(d,bx(u-vec2(0,.40),vec2(.76,.045)));float k=u.y-.70-.13*u.x*u.x;d=min(d,bx(vec2(u.x,k),vec2(.98,.072)));return min(d,bx(u-vec2(0,.55),vec2(.05,.12)));}
float blob(vec2 p,vec2 c,float s){p-=c;return exp(-dot(p,p)/(s*s));}
vec3 idle(vec2 p){
  vec2 w=vec2(vn(p*2.1+T*.09),vn(p*2.1+9.-T*.08))-.5;
  vec2 q=p+w*.34;
  float br=1.+.07*sin(T*1.1)+H*.22;
  float h=blob(q,vec2(-.20+.10*sin(T*.21),CY+.34+.06*cos(T*.27)),.36*br)
         +blob(q,vec2(.24+.07*cos(T*.19),CY-.02+.10*sin(T*.23)),.40*br)*1.05
         +blob(q,vec2(-.18+.10*cos(T*.17),CY-.46+.07*sin(T*.3)),.34*br)*.95
         +blob(q,P.xy,.24)*P.z*.7;
  if(W>=0.){float r=length(p-vec2(0,CY));h+=.45*exp(-pow((r-W*1.25)*7.,2.))*exp(-W*1.5);}
  h+=(vn(p*4.3+T*.12)-.5)*.16;
  float f=h*(8.+2.*E)-T*.22,b=fract(f),aa=fwidth(f)*1.4;
  float edge=pow(b,5.)*smoothstep(0.,aa,1.-b);
  float glow=pow(b,1.6)*.26;
  float mask=smoothstep(.16,.62,h);
  vec3 c=irid(floor(f)*.115+T*.03+p.y*.22);
  c=mix(c,C*(.55+.75*b),CA);
  return c*(edge*1.15+glow)*mask*(.62+E*.7);}
vec3 gold(vec2 p){
  vec2 q=p-vec2(0,CY);float a=atan(q.y,q.x),r=length(q);
  float ray=pow(pn(a,38.,T*.35),2.)*1.5+pow(pn(a,107.,T*.6),4.)*1.3;
  vec3 c=vec3(1.,.70,.20)*ray*smoothstep(1.5,.05,r)*1.05;
  c+=vec3(1.,.86,.50)*exp(-r*5.)*1.1+vec3(.42,.03,.03)*smoothstep(1.3,.1,r)*.8;
  float u=r*13.-F*3.;c+=vec3(1.,.78,.3)*pow(fract(u),9.)*.35*exp(-r*1.2);
  return c;}
vec3 doom(vec2 p){
  vec2 q=p-vec2(0,CY);float r=length(q);
  vec2 pw=p+(vec2(vn(p*7.),vn(p*7.+8.))-.5)*.16;vec3 v=voro(pw*vec2(3.1,2.3)+3.);vec3 v2=voro(p*9.+11.);
  float grow=smoothstep(r-.08,r+.05,F*.9);
  float fl=.65+.35*vn(vec2(T*5.,v.y));
  float cr=(exp(-v.x*46.)*1.7+exp(-v.x*8.)*.42)*grow*(.35+.9*vn(p*2.6+4.));
  float c2=exp(-v2.x*26.)*.35*grow*vn(p*3.+T*.3);
  vec3 c=vec3(1.,.07,.10)*(cr*fl+c2)+vec3(1.,.55,.35)*exp(-v.x*70.)*grow*fl;
  c+=vec3(.20,0.,.015)*fbm(p*3.+vec2(0,-T*.35))*1.2;
  return c*smoothstep(1.35,.15,r);}
vec3 blast(vec2 p){
  vec2 q=p-vec2(0,CY);float r=length(q),a=atan(q.y,q.x);
  float s=(a/6.2831853+.5)*26.+pn(a,31.,3.)*1.6,id=mod(floor(s),26.),k=fract(s);
  float len=.55+h11(id)*.9;
  vec3 c=irid(id*.37+T*.12-r*.4)*(.35+.65*k)*smoothstep(len,len-.5,r-F*.25);
  c+=vec3(1)*smoothstep(.965,1.,k)*.7*smoothstep(1.3,.1,r);
  for(int i=0;i<3;i++){float rr=F*1.5-float(i)*.24;c+=(rr>0.?1.:0.)*irid(float(i)*.3+a/6.2831853)*exp(-pow((r-rr)*22.,2.))*1.6*exp(-rr*.6);}
  float ring=fract(r*5.-T*1.1);c+=irid(r+T*.2)*pow(ring,8.)*.5*exp(-r*1.1);
  c+=vec3(1.,.97,.9)*exp(-r*(5.+F*2.))*1.8;
  return c;}
vec3 hole(vec2 p){
  vec2 q=p-vec2(0,CY);float r=length(q),a=atan(q.y,q.x);
  float g=smoothstep(0.,2.5,F),R0=.40*g+.001;
  float n=pn(a,13.,r*9.-T*.2)*.62+pn(a,29.,r*19.+T*.15)*.3;
  float ring=exp(-abs(r-R0)*70.)*1.7+exp(-max(r-R0,0.)*9.)*.75*step(R0,r)*n*1.6;
  float dop=.25+.95*pow(.5+.5*cos(a-2.5),2.);
  vec3 c=mix(vec3(.92,.94,1.),irid(a/6.2831853+.2),.45)*ring*dop*g;
  vec2 st=p*26.;float s=step(.988,h21(floor(st)))*smoothstep(.22,0.,length(fract(st)-.5));
  c+=s*.6*step(R0*1.15,r)*(.5+.5*sin(T*.8+h21(floor(st)+3.)*30.))*g;
  return c;}
vec3 divine(vec2 p){
  vec2 q=p-vec2(0,CY);float r=length(q),a=atan(q.y,q.x);
  vec2 w=vec2(fbm(p*1.7+T*.07),fbm(p*1.7+5.2-T*.06));
  float f=fbm(p*1.5+w*1.9);
  vec3 c=mix(vec3(1.,.985,.96),irid(f*1.5+T*.05+w.x*.4),.31+.10*sin(f*7.));
  c=mix(c,vec3(1.,.97,.94),.26);
  float h=f*13.-T*.18;c=mix(c,vec3(.92,.62,.16),pow(fract(h),20.)*.6);
  float ray=pow(pn(a,57.,T*.25),3.);c+=vec3(1.,.9,.62)*ray*.55*smoothstep(1.2,.1,r);
  float hr=exp(-abs(r-.56-.012*sin(T))*90.)+.6*exp(-abs(r-.60)*160.);c=mix(c,vec3(.93,.64,.15),clamp(hr,0.,1.)*.9);
  c+=vec3(1.,.95,.8)*exp(-r*3.4)*.5;
  return c*.93;}
// 千本鳥居のトンネル。V=(進んだ距離, 速さ, 最後の門, 扉の開き)
vec3 tunnel(vec2 p){
  vec2 q=p-vec2(.05*sin(V.x*.21),CY+.04*cos(V.x*.17));q*=rot(.10*sin(V.x*.13));float r=length(q)+1e-3,a=atan(q.y,q.x),dep=.42/r;
  float h=pn(a,9.,dep*1.3+V.x*.55)*1.5+pn(a,23.,dep*2.+V.x*.55)*.35,f=h*5.+dep*.6,b=fract(f),w=fwidth(f);
  float ln=pow(b,5.)*smoothstep(0.,w*1.5+.001,1.-b)*smoothstep(.9,.25,w);
  vec3 c=hue(floor(f)*.13+dep*.08)*(ln*1.25+pow(b,2.)*.16)*smoothstep(.03,.30,r);
  float st=pow(pn(a,149.,V.x*.5+dep*.25),6.)*3.2+pow(pn(a,61.,V.x*.3+dep*.1),5.)*1.4;c+=(hue(a*.1591549)+.25)*st*V.y*smoothstep(.05,.5,r);
  c+=(hue(.3)+.5)*exp(-r*(11.-6.*V.y))*(.55+V.y*.9)*(1.-V.z*.8);
  float sp=2.4,k0=fract(V.x/sp);
  for(int i=5;i>=0;i--){float dz=(float(i)+1.-k0)*sp-.25;if(dz<.12)continue;float s=1.25/dz;vec2 u=(q+vec2(0,.05*s))/s;float d=torii(u);float fog=smoothstep(13.,2.,dz)*(1.-smoothstep(.2,1.,V.z));
    float px=fwidth(u.x)*1.2;c=mix(c,vec3(.01,.0,.02),smoothstep(px,-px,d)*fog*.92);
    c+=hue(float(i)*.11-floor(V.x/sp)*.11+.2)*(exp(-abs(d)*26.)*.95+exp(-abs(d)*90.)*1.2)*fog;}
  if(V.z>.001){float s=.13+V.z*.60;vec2 u=(q+vec2(0,.03))/s;float d=torii(u),px=fwidth(u.x)*1.2,vis=smoothstep(0.,.15,V.z);
    float in_=step(abs(u.x),.60)*step(u.y,.36)*step(-1.2,u.y),op=V.w*.62;
    float seam=abs(u.x);vec3 lt=mix(hue(u.y*.4+T*.2),vec3(1),.62)*(1.1+.3*pn(a,40.,T));
    vec2 dv=vec2((abs(u.x)-op)*1.,u.y);float dl=length(dv-vec2(0.,-.36));float df=dl*13.+vn(dv*3.)*1.6,db=fract(df);
    vec3 door=vec3(.02,.012,.04)+hue(floor(df)*.12)*pow(db,6.)*.8;door+=hue(.5)*exp(-abs(dl-.17)*70.)*1.1;door*=.8+.2*step(.02,dv.x);
    vec3 gate=seam<op?lt:door;gate+=(hue(.1)+.6)*exp(-max(seam-op,0.)*(26.-V.w*16.))*(.35+V.w*8.);
    c=mix(c,gate,in_*vis);c=mix(c,vec3(.015,0,.02),smoothstep(px,-px,d)*vis);c+=hue(.2+u.x*.2)*(exp(-abs(d)*20.)+exp(-abs(d)*80.)*1.4)*vis;
    float ray=pow(pn(a,71.,T*.5),3.);c+=(hue(a*.1591549)+.4)*ray*V.w*3.*exp(-r*1.2);}
  return c;}
// 大鈴。V=(振れ, 鳴ってからの秒, ひび, 大きさ)
vec3 suzu(vec2 p){
  vec2 q=p-vec2(0,CY-.04);float r=length(q),a=atan(q.y,q.x);vec3 c=vec3(0);
  float wv=vn(p*3.+T*.1)*.16;float f=(r+wv)*9.-T*.35,b=fract(f);c+=hue(floor(f)*.12)*pow(b,6.)*.30*smoothstep(1.5,.2,r);
  for(int i=0;i<4;i++){float R0=V.y*1.5-float(i)*.13;if(R0>0.)c+=(hue(float(i)*.17+a*.1591549)+.15)*exp(-pow((r+wv*.5-R0)*(17.-float(i)*2.),2.))*1.15*exp(-V.y*1.5);}
  if(V.w<.01)return c;
  vec2 pv=vec2(0,CY+1.05);vec2 u=(p-pv)*rot(V.x)+vec2(0,1.05);u/=V.w;float L=.37,d=length(u);
  float rp=step(abs(u.x),.045)*step(L*1.12,u.y);if(rp>0.){float s=sin((u.y*2.+u.x*5.)*26.);c=mix(vec3(.05,.02,.08),hue(u.y*.6)*1.1+.1,smoothstep(-.2,.5,s))*(1.-abs(u.x)*12.);}
  float rg=abs(length(u-vec2(0,L*1.16))-.060)-.020;c=mix(c,hue(.3)*.6+.5*pow(.5+.5*sin(u.x*60.+T),3.),smoothstep(.005,-.005,rg));
  if(d<L){vec2 n=u/L;float z=sqrt(max(0.,1.-dot(n,n)));float e=n.x*.7+n.y*1.1+z*.8+V.x*1.4;
    vec3 m=mix(hue(e*.55+.1)*.75,vec3(.92,.94,1.),pow(.5+.5*sin(e*5.),3.)*.75)*(.25+.85*z)+vec3(1)*pow(max(0.,dot(normalize(vec3(n,z)),normalize(vec3(-.4,.6,.75)))),26.)*1.3;
    float ey=n.y+.10+.22*n.x*n.x;m*=1.-.75*exp(-abs(abs(ey)-.075)*70.);m=mix(m,m*1.25+.06,smoothstep(.07,.05,abs(ey)));
    float sl=max(abs(n.x)-.05,n.y+.30);float ho=min(length(n-vec2(0,-.36))-.13,sl);m=mix(m,vec3(.01,0,.02),smoothstep(.015,-.015,ho));
    vec3 v=voro(n*3.1+7.);float g=smoothstep(d/L-.1,d/L+.12,V.z*1.25);m+=(hue(v.y*.3)+.8)*(exp(-v.x*42.)*2.2+exp(-v.x*9.)*.5)*g;
    m+=hue(.2)*pow(1.-z,3.)*1.2;c=m;}
  else c+=hue(a*.1591549)*exp(-(d-L)*13.)*(.35+V.z*1.6);
  return c;}
// 日食。V=(影のずれ, コロナ, 光の輪, 大きさ)
vec3 eclipse(vec2 p){
  vec2 q=p-vec2(0,CY);float r=length(q),a=atan(q.y,q.x),L=.34*V.w+.001;vec2 mo=vec2(V.x*L*2.15,V.x*L*.7);
  float ray=pn(a,17.,T*.25+r)*.6+pn(a,47.,T*.4)*.4;float co=exp(-max(r-L,0.)*(6.2-min(V.y,2.4)*1.9))*(.35+ray*1.1)*(.35+V.y);
  vec3 c=(hue(a*.1591549+r*.8)*1.1+.12)*co*step(L,r);
  float f=(r+vn(p*4.+T*.1)*.12)*13.-T*.4,b=fract(f);c+=hue(floor(f)*.1)*pow(b,7.)*exp(-r*1.3)*(.3+V.y*.4)*step(L,r);
  if(r<L){vec2 n=q/L;float z=sqrt(1.-dot(n,n));float g=vn(n*3.+vec2(T*.2,0))*2.2+vn(n*7.-T*.15);float gb=fract(g*2.2);c=mix(hue(g*.25),vec3(1.),.45)*(.65+.5*z)+hue(g*.3)*pow(gb,6.)*.7;}
  float md=length(q-mo)-L*1.015,px=fwidth(r)*1.5;c=mix(c,vec3(.002,0,.006),smoothstep(px,-px,md));c+=hue(.2)*exp(-abs(md)*110.)*.35;
  if(V.z>0.){vec2 dp=q-vec2(.707,.707)*L;float dd=length(dp);c+=vec3(1)*exp(-dd*(26.-V.z*23.))*V.z*2.6;c+=(hue(a*.1591549)+.5)*exp(-abs(r-L)*60.)*V.z*2.;float fl=exp(-abs(dp.y+dp.x)*30.)+exp(-abs(dp.y-dp.x)*30.);c+=fl*exp(-dd*2.4)*V.z;}
  return c;}
// 花火の夜：水面に等高線がうつる。V=(火の高さ, 照り返し, 位置)
vec3 night(vec2 p){
  float hz=-.52;vec3 c=vec3(.004,.003,.012)*(1.+p.y);vec2 st=p*24.;c+=step(.985,h21(floor(st)))*smoothstep(.25,0.,length(fract(st)-.5))*.35*step(hz,p.y);
  float d=length(p-vec2(V.z,V.w*1.6));c+=hue(d*.4)*V.y*exp(-d*2.1)*.5+(hue(.2)+.8)*V.y*V.y*exp(-d*11.)*1.3;
  if(p.y<hz){float y=hz-p.y+.03;vec2 u=vec2(p.x/y*.16,1./y*.35+T*.25);float f=(vn(u*vec2(2.5,1.6))+vn(u*5.)*.3)*6.,b=fract(f),w=fwidth(f);c+=hue(floor(f)*.12)*pow(b,5.)*smoothstep(.9,.2,w)*(.22+V.y*1.5*exp(-abs(p.x-V.z)*1.6))*smoothstep(0.,.1,y);}
  c+=hue(.2)*exp(-abs(p.y-hz)*90.)*(.15+V.y*.6);return c;}
// 運勢の滝。V=(流れ, 速さ)
vec3 flow(vec2 p){
  float y=p.y*(.55-V.y*.35)+V.x*.12;float f=(vn(vec2(p.x*4.6,y*2.4))+vn(vec2(p.x*11.,y*1.2+4.))*.35)*7.,b=fract(f),w=fwidth(f);
  vec3 c=hue(floor(f)*.12)*(pow(b,5.)*smoothstep(0.,w*1.5,1.-b)*.8+pow(b,2.)*.10);
  float s=pow(vn(vec2(p.x*46.,p.y*.5+V.x*.5)),7.)*3.;c+=(hue(p.x*.4)+.2)*s*V.y;c*=.30+.9*smoothstep(.10,.55,abs(p.x));
  return c*smoothstep(1.15,.35,abs(p.y))+hue(.2)*exp(-abs(p.y-CY)*9.)*.07;}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y*.62);
  vec3 c=vec3(0);
  if(X<.999)c=idle(p);
  if(X>.001){vec3 d=M==1?gold(p):M==2?doom(p):M==3?blast(p):M==4?hole(p):M==5?divine(p):M==6?tunnel(p):M==7?suzu(p):M==8?eclipse(p):M==9?night(p):flow(p);c=mix(c,d,X);}
  float g=h21(gl_FragCoord.xy+fract(T*7.)*91.)-.5;
  float l=dot(c,vec3(.3,.6,.1));c+=g*(.05+.11*smoothstep(0.,.35,l)*(1.-.8*smoothstep(.45,.9,l)));
  O=vec4(c,1);}
`;

// カード：p は幅1の座標。style 0紙 1銀 2金 3凶 4ホロ 5虚無 6神 7パック 8裏面
const CARD_FS = GLSL_COMMON + `
uniform vec2 R; uniform float T,SD; uniform vec2 L; uniform vec3 C1,C2,C3; uniform int S; uniform sampler2D D; uniform vec3 MP;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sd(vec2 p){vec2 m=(p-MP.xy)/MP.z;vec2 c=clamp(m,-.79,.79);
  return (texture(D,vec2(c.x,-c.y)/1.6+.5).r+length(m-c))*MP.z;}
vec2 grad(vec2 p){float e=.006;return vec2(sd(p+vec2(e,0))-sd(p-vec2(e,0)),sd(p+vec2(0,e))-sd(p-vec2(0,e)))/(2.*e);}
float line(float f,float w){float a=fwidth(f);float d=abs(fract(f)-.5);return 1.-smoothstep(w*a,(w+1.)*a,d);}
float aa(float d){float w=fwidth(d);return smoothstep(w,-w,d);}
vec3 metal(vec2 p,vec2 n,vec3 lo,vec3 mid,vec3 hi){
  float e=n.x*.9+n.y*.7+L.x*.7+L.y*.5+p.y*.9+p.x*.35;
  float s=.5+.5*sin(e*6.),s2=pow(.5+.5*sin(e*6.+1.4),10.),s3=pow(.5+.5*sin(e*17.+.6),6.);
  return mix(lo,mid,s)+hi*(s2*.75+s3*.16);}
float glint(vec2 p,float n){vec2 g=p*n,i=floor(g),f=fract(g)-.5;vec2 o=(h22(i+SD)-.5)*.6;f-=o;
  float r=h21(i+3.3+SD);float on=pow(max(0.,sin(r*40.+T*(.8+r)+L.x*7.+L.y*5.)),14.);
  float st=exp(-abs(f.x)*26.)*exp(-abs(f.y)*5.)+exp(-abs(f.y)*26.)*exp(-abs(f.x)*5.);
  return st*on*step(.35,r);}
float seigai(vec2 u){float r=floor(u.y*4.),l=9.;for(int i=0;i<2;i++){float k=r-float(i);
    float o=.5*mod(k,2.);vec2 c=vec2(floor(u.x-o)+.5+o,k*.25);float d=length(u-c);if(d<.5)l=d;}return l;}
void main(){
  vec2 uv=gl_FragCoord.xy/R;vec2 p=(uv-.5)*vec2(1.,R.y/R.x);float hh=.5*R.y/R.x;
  float e=-box(p,vec2(.5,hh),.05);
  float d=sd(p);vec2 g=grad(p);
  float nz=vn(p*5.+SD*3.)-.5;float dn=d+nz*.10*smoothstep(0.,.3,d);
  vec2 bev=g*smoothstep(-.05,-.002,d);
  float in_=aa(d);
  vec3 c;
  float panel=smoothstep(-.20,-.36,p.y);
  if(S==0){
    c=C1*(1.-.05*vn(p*160.))*(1.-.10*fbm(p*4.+SD));
    float ln=line(dn*15.-T*.10,.55);c=mix(c,C2,ln*step(0.,d)*.62*smoothstep(.62,.05,d)*(1.-panel));
    c=mix(c,C2,aa(d-.012));c=mix(c,C3,in_);
    vec2 ht=mat2(.8,.6,-.6,.8)*p*62.;float sh=smoothstep(.02,.30,-dot(p-MP.xy,normalize(vec2(-.6,.8)))+.08);
    c=mix(c,C1,in_*smoothstep(.05,.12,sh)*smoothstep(.09,-.09,length(fract(ht)-.5)-.44*sh)*.85);
    c=mix(C3,c,smoothstep(.034,.036,e));c=mix(c,C2,(1.-smoothstep(.0015,.004,abs(e-.046)))*.8);
  }else if(S==1){
    c=mix(vec3(.012,.03,.16),vec3(.05,.16,.62),smoothstep(-.7,.7,p.y+p.x*.4));
    float st=p.x*.75+p.y+L.x*.45-L.y*.3;float bd=smoothstep(.30,.5,abs(fract(st*2.1)-.5));
    vec3 br=vec3(.52,.62,.84)*(.55+.45*vn(vec2(st*170.,1.)));
    c=mix(c,br*(.35+.75*pow(.5+.5*sin(st*5.+L.y*2.),2.)),bd*.62*(1.-panel));
    c+=vec3(.75,.86,1.)*line(dn*14.-T*.14,.6)*step(0.,d)*smoothstep(.7,.0,d)*.6*(1.-panel);
    vec3 m=metal(p,bev,vec3(.20,.26,.42),vec3(.80,.86,.97),vec3(.6));
    c=mix(c,vec3(.0,.01,.08),aa(d-.016));c=mix(c,m,in_);
    c=mix(c,vec3(.01,.02,.10),panel*.75);
    vec3 fr=metal(p*1.4,vec2(0),vec3(.24,.30,.44),vec3(.82,.88,.98),vec3(.6));
    c=mix(fr,c,smoothstep(.026,.028,e));c=mix(c,fr,1.-smoothstep(.002,.004,abs(e-.040)));
  }else if(S==2){
    float k=seigai(p*5.6+vec2(0.,SD));float r1=abs(fract(k*6.)-.5);
    vec3 gf=metal(p,g*.10,vec3(.42,.20,.02),vec3(1.,.74,.26),vec3(1.,.85,.5)*.8);
    c=mix(C2,C1,smoothstep(-.7,.6,p.y));c*=1.-.35*smoothstep(.0,.5,k);
    c=mix(c,gf,smoothstep(.30,.42,r1)*.62*(1.-panel));
    c+=vec3(1.,.55,.15)*exp(-max(d,0.)*9.)*.55*(1.-panel);
    c=mix(c,vec3(.26,.01,.02),aa(d-.020));
    c=mix(c,metal(p,bev*1.3,vec3(.50,.24,.02),vec3(1.,.78,.30),vec3(1.,.9,.62)),in_);
    c=mix(c,vec3(.20,.0,.015),panel*.82);
    vec3 fr=metal(p*1.6,vec2(0),vec3(.45,.21,.02),vec3(1.,.76,.28),vec3(1.,.9,.6));
    vec2 q=abs(p)*22.;float as=min(abs(fract(q.x+q.y)-.5),abs(fract(q.x-q.y)-.5));
    vec3 fr2=mix(fr,vec3(.33,.05,.02),smoothstep(.10,.16,as)*.75);
    c=mix(fr2,c,smoothstep(.052,.054,e));
    c=mix(c,fr,1.-smoothstep(.004,.006,min(abs(e-.055),abs(e-.004))));
    c+=vec3(1.,.9,.6)*glint(p,7.)*.9;
  }else if(S==3){
    vec2 pw=p+(vec2(vn(p*9.+SD),vn(p*9.+8.))-.5)*.12;vec3 v=voro(pw*vec2(3.8,3.)+SD);float fl=.7+.3*vn(vec2(T*3.,v.y));
    vec2 lp=p-L*vec2(.4,-.4);float lit=exp(-dot(lp,lp)*5.);
    c=vec3(.028,.012,.016)+vec3(.16,.02,.03)*fbm(p*5.+vec2(0,-T*.2));
    c+=(vec3(1.,.06,.10)*(exp(-v.x*34.)*1.2+exp(-v.x*9.)*.30)+vec3(1.,.6,.4)*exp(-v.x*90.))*fl*(.25+lit*1.1)*(1.-panel*.8);
    float ln=line(dn*13.+T*.35,.5);c+=vec3(1.,.08,.12)*ln*step(0.,d)*exp(-d*7.)*1.2;
    c+=vec3(1.,.05,.08)*exp(-max(d,0.)*16.)*.8;
    c=mix(c,vec3(0),aa(d-.010));
    vec3 m=metal(p,bev*1.2,vec3(.02,.0,.01),vec3(.16,.05,.07),vec3(1.,.16,.2)*.9);
    c=mix(c,m+vec3(1.,.10,.12)*smoothstep(-.03,0.,d)*.9,in_);
    c=mix(c,vec3(.02,.0,.004),panel*.7);
    float b=e-fbm(p*9.+SD)*.085+.012;c=mix(c,vec3(0),smoothstep(.012,-.002,b));
    c+=vec3(1.,.28,.06)*exp(-abs(b-.012)*150.)*fl+vec3(1.,.05,.05)*exp(-max(b,0.)*36.)*.35;
  }else if(S==4){
    vec2 q=p-MP.xy;float r=length(q),a=atan(q.y,q.x);
    float s=(a/6.2831853+.5)*24.+pn(a,25.,SD)*1.5,id=mod(floor(s),24.),k=fract(s);
    float hue=h11(id+SD)*1.7+r*.9+L.x*.8+L.y*.55+T*.03;
    c=irid(hue)*(.42+.72*pow(.5+.5*sin(hue*9.+id),2.));
    c=mix(c,vec3(1),pow(.5+.5*sin(hue*6.283+L.x*5.),16.)*.6);
    vec2 ht=mat2(.7,.7,-.7,.7)*p*40.;c*=1.-.45*aa((length(fract(ht)-.5)-.42*smoothstep(.25,.75,r))/40.);
    c+=smoothstep(.95,1.,k)*.8;
    c+=irid(d*3.-T*.2+.5)*line(dn*11.-T*.5,1.)*step(0.,d)*exp(-d*3.)*1.1;
    c=mix(c,vec3(1),aa(d-.040));c=mix(c,vec3(.03,.0,.09),aa(d-.024));
    vec3 m=metal(p,bev*1.5,irid(p.y*.8+L.x*.7+.1)*.45,mix(irid(p.x*.8+p.y*.5-L.y*.8),vec3(1),.42),vec3(1.));
    c=mix(c,m,in_);
    c=mix(c,vec3(.04,.0,.12),panel*.86);
    c=mix(mix(irid(p.y*1.2+p.x+L.x),vec3(1),.45),c,smoothstep(.016,.018,e));
    c+=glint(p,6.)*1.2+glint(p+3.,10.)*.7;
  }else if(S==5){
    vec2 lp=p-L*vec2(.42,-.55)-vec2(-.05,.12);float lit=exp(-dot(lp,lp)*7.);
    c=vec3(.004);
    c+=mix(vec3(.8),irid(d*2.+p.y*.6+L.x),.6)*line(dn*15.-T*.05,.35)*step(0.,d)*lit*.62*(1.-panel);
    c=mix(c,vec3(0),aa(d-.002));
    float rim=exp(-abs(d+.003)*220.);c+=mix(vec3(1),irid(p.x+p.y+L.x*.6),.35)*rim*(.34+lit*1.6);
    float an=.3+.7*pow(.5+.5*sin(atan(p.y,p.x)*2.+L.x*3.+L.y*2.+T*.3),4.);
    c+=irid(p.y*.7+p.x*.5+L.x*.5)*(1.-smoothstep(.0015,.004,abs(e-.024)))*an*.9;
  }else if(S==6){
    vec2 w=vec2(vn(p*2.2+T*.09+SD),vn(p*2.2+4.-T*.08));float f=vn(p*1.6+w*2.2+L*.35)*.8+.2*vn(p*5.+w*3.);
    c=mix(vec3(1.,.985,.96),irid(f*1.4+L.x*.55-L.y*.4+T*.03),.44);
    c+=pow(.5+.5*sin(f*18.+L.x*5.+L.y*4.),8.)*.38;
    vec2 q=p-MP.xy;float a=atan(q.y,q.x),r=length(q);
    c+=vec3(1.,.86,.5)*pow(pn(a,50.,T*.3+SD),3.)*.9*smoothstep(.7,.1,r);
    vec3 au=metal(p,bev*1.4,vec3(.62,.33,.03),vec3(1.,.80,.34),vec3(1.,.95,.75));
    c=mix(c,vec3(.86,.55,.10),line(dn*13.-T*.22,.7)*step(0.,d)*smoothstep(.62,.03,d)*.85);
    float hr=min(abs(r-.40),abs(r-.425)+.002);c=mix(c,au,(1.-smoothstep(.003,.006,hr))*step(0.,d));
    c=mix(c,vec3(1),aa(d-.026)*.95);c=mix(c,au,in_);
    c=mix(c,vec3(1.,.985,.95),panel*.80);
    vec3 fr=metal(p*1.7,vec2(0),vec3(.64,.34,.03),vec3(1.,.82,.36),vec3(1.,.95,.7));
    float e2=e;vec2 cc=abs(p)-vec2(.5,hh)+.075;float cr=length(cc)-.030;
    c=mix(fr,c,smoothstep(.020,.022,e2));c=mix(c,fr,1.-smoothstep(.002,.004,abs(e2-.034)));
    c=mix(c,fr,aa(cr));c=mix(c,vec3(1),aa(cr+.012));
    c+=vec3(1.,.95,.8)*(glint(p,6.)*1.3+glint(p+5.,11.)*.9);
  }else if(S==7){
    float e1=.02;vec2 q=mat2(.9,.5,-.35,.95)*p*vec2(2.3,1.5)+SD*5.;
    float n0=vn(q)+.22*vn(q*2.7),nx=vn(q+vec2(e1,0))+.22*vn((q+vec2(e1,0))*2.7)-n0,ny=vn(q+vec2(0,e1))+.22*vn((q+vec2(0,e1))*2.7)-n0;vec2 n=vec2(nx,ny)/e1;
    float edge=smoothstep(.5,.40,abs(p.x));n.x+=(1.-edge)*2.2*sign(p.x);
    float env=n.x*.17+n.y*.13+p.y*.36+p.x*.12+L.x*.55+L.y*.4;
    c=mix(irid(env*1.1+SD*.23+.1),vec3(1.),.10)*(.66+.42*pow(.5+.5*sin(env*9.),2.));
    c+=pow(.5+.5*sin(env*11.+1.),18.)*.62;
    float ln=line(dn*12.-T*.16,1.1)*step(0.,d);
    c=mix(c,vec3(.01,.0,.05),ln*smoothstep(.72,.02,d)*.88);
    c=mix(c,vec3(.01,.0,.05),aa(d-.022));
    c=mix(c,irid(env*2.+.45+SD*.21)*.35+vec3(1)*pow(.5+.5*sin(env*8.+bev.x*2.+bev.y),4.)*.95+.12,in_);
    float cp=step(hh-.105,abs(p.y));c=mix(c,c*(.45+.75*(.5+.5*sin(p.x*190.)))+.05,cp);
    c*=1.-.6*exp(-abs(abs(p.y)-(hh-.105))*130.);
    c*=.72+.28*edge;
  }else{
    float f=dn*13.-T*.2,b=fract(f);
    c=vec3(.012,.008,.03)+irid(floor(f)*.11+p.y*.4+L.x*.4+T*.02)*(pow(b,5.)*1.0+pow(b,1.5)*.20)*step(0.,d)*smoothstep(.75,.0,d);
    c=mix(c,vec3(0),aa(d-.008));
    c=mix(c,metal(p,bev,irid(p.y+L.x*.5)*.35,mix(irid(p.y+p.x+.3+L.x*.6),vec3(1),.35),vec3(1)),in_);
    vec3 fr=irid(p.y*.8+p.x*.6+L.x*.6)*1.05;
    c=mix(c,fr,1.-smoothstep(.003,.006,abs(e-.034)));c+=fr*exp(-max(e,0.)*50.)*.25;
  }
  vec2 gp=p-vec2(L.x*.55,-L.y*.7+.1);float gl=pow(max(0.,1.-length(gp)*1.15),3.);
  c+=gl*(S==0?.06:S==5?.05:S==6?.12:.17);
  O=vec4(c,1);}
`;

function makeGL(canvas, fs, uniforms, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', ...opts });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(o)); return o; };
  const g = { gl, canvas, u: {}, lost: false };
  g.init = () => {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of uniforms) g.u[n] = gl.getUniformLocation(pr, n);
  };
  g.init();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); g.lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { g.lost = false; g.onrestore?.(); g.init(); });
  g.size = (w, h) => { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); };
  g.draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  return g;
}

const hex = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };

// ---- 絵柄 → 距離場。等高線はすべてこの距離から生える ----
const SDF = (() => {
  const N = 384, OUT = 192, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const rr = (x, y, w, h, r = 0) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  function paint(art) {
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#000'; cx.fillRect(0, 0, N, N);
    const s = N / 1.6 / 100, o = N * (.5 - .5 / 1.6); cx.setTransform(s, 0, 0, s, o, o);
    cx.lineCap = cx.lineJoin = 'round';
    for (const t of art.split(';')) {
      if (!t) continue;
      const m = t.match(/^([wkWK])(\d*\.?\d*)([\s\S]*)$/), col = /w/i.test(m[1]) ? '#fff' : '#000';
      let d = m[3];
      if (d[0] === '@') d = circ(...d.slice(1).split(',').map(Number));
      if (d[0] === '#') d = rr(...d.slice(1).split(',').map(Number));
      const path = new Path2D(d);
      if (m[2]) { cx.strokeStyle = col; cx.lineWidth = +m[2]; cx.stroke(path); } else { cx.fillStyle = col; cx.fill(path); }
    }
    return cx.getImageData(0, 0, N, N).data;
  }
  const f = new Float32Array(N), v = new Int16Array(N), z = new Float32Array(N + 1);
  function edt(g) { // Felzenszwalb の二乗距離変換
    const pass = (off, st) => {
      for (let i = 0; i < N; i++) f[i] = g[off + i * st];
      let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
      for (let q = 1; q < N; q++) {
        let s;
        do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
        k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
      }
      k = 0;
      for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; g[off + q * st] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let x = 0; x < N; x++) pass(x, N);
    for (let y = 0; y < N; y++) pass(y * N, 1);
  }
  const cache = new Map();
  return { OUT, get(art) {
    if (cache.has(art)) return cache.get(art);
    const px = paint(art), A = new Float32Array(N * N), B = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { const on = px[i * 4] > 127; A[i] = on ? 0 : 1e9; B[i] = on ? 1e9 : 0; }
    edt(A); edt(B);
    const out = new Float32Array(OUT * OUT), u = 1.6 / N;
    for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
      let s = 0;
      for (const j of [0, 1]) for (const i of [0, 1]) { const k = (y * 2 + j) * N + x * 2 + i; s += Math.sqrt(A[k]) - Math.sqrt(B[k]); }
      out[y * OUT + x] = s / 4 * u;
    }
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    cache.set(art, out); return out;
  } };
})();

const MARK = 'W6M50 16m-8 0a8 8 0 1 1 16 0a8 8 0 1 1 -16 0;w@50,58,36;K4M13 52Q50 64 87 52;K4M15 60Q50 72 85 60;k@50,76,6;K5M50 76V95'; // 鈴の印

function makeCardGL(canvas) {
  const names = ['R', 'T', 'SD', 'L', 'C1', 'C2', 'C3', 'S', 'D', 'MP'];
  const g = makeGL(canvas, CARD_FS, names); if (!g) return null;
  const { gl, u } = g; let tex, cur;
  const mk = () => { tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); cur = null; };
  mk(); g.onrestore = mk;
  g.render = (o, w, h, t, tilt) => {
    if (g.lost) return;
    g.size(w, h);
    if (cur !== o.art) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SDF.OUT, SDF.OUT, 0, gl.RED, gl.FLOAT, SDF.get(o.art)); cur = o.art; }
    gl.uniform2f(u.R, w, h); gl.uniform1f(u.T, t); gl.uniform1f(u.SD, o.seed); gl.uniform2f(u.L, tilt[0], tilt[1]);
    gl.uniform3fv(u.C1, o.c[0]); gl.uniform3fv(u.C2, o.c[1]); gl.uniform3fv(u.C3, o.c[2]);
    gl.uniform1i(u.S, o.style); gl.uniform1i(u.D, 0); gl.uniform3fv(u.MP, o.mp);
    g.draw();
  };
  return g;
}
const cardLook = card => ({ style: GRADES[card.g].style, seed: card.id * 1.37, c: GRADES[card.g].c.map(hex), art: card.art,
  mp: card.g === 'mu' ? [0, .10, .5] : card.g === 'kami' ? [-.02, .13, .56] : [-.125, .10, .56] });
const BACK_LOOK = { style: 8, seed: 2, c: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], art: MARK, mp: [0, 0, .42] };
const packLook = i => ({ style: 7, seed: i, c: BACK_LOOK.c, art: MARK, mp: [0, .10, .56] });
