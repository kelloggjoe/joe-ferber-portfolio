// All the GLSL. Linear HDR color throughout; the last pass tone maps it.
const NOISE = `
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx)*2.-1.;}
float gn(vec3 p){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);vec2 o=vec2(0,1);
 return mix(mix(mix(dot(h3(i),f),dot(h3(i+o.yxx),f-o.yxx),u.x),mix(dot(h3(i+o.xyx),f-o.xyx),dot(h3(i+o.yyx),f-o.yyx),u.x),u.y),
 mix(mix(dot(h3(i+o.xxy),f-o.xxy),dot(h3(i+o.yxy),f-o.yxy),u.x),mix(dot(h3(i+o.xyy),f-o.xyy),dot(h3(i+1.),f-1.),u.x),u.y),u.z);}
float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*gn(p);p=p*2.03+17.3;a*=.5;}return s;}
`;
const HEAT = `
vec3 glow(float t){t=max(t,0.);t=min(t,3.2);return vec3(1.7,.2,.015)*smoothstep(.08,.8,t)*t+vec3(.8,.5,.1)*smoothstep(.9,2.2,t)*t+vec3(.4,.45,.45)*smoothstep(2.3,3.6,t)*t;}
float shade(vec3 p,vec3 L,float R){float d=dot(p,L);if(d>0.)return 1.;float q=length(p-L*d);return smoothstep(R*.96,R*1.03,q);}
`;
const V = '#version 300 es\nprecision highp float;precision highp int;precision highp samplerCube;\n';
export const QUAD = V + `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FACE = `uniform int uFace;in vec2 uv;
vec3 faceDir(){vec2 p=uv*2.-1.;if(uFace==0)return normalize(vec3(1,-p.y,-p.x));if(uFace==1)return normalize(vec3(-1,-p.y,p.x));if(uFace==2)return normalize(vec3(p.x,1,p.y));if(uFace==3)return normalize(vec3(p.x,-1,-p.y));if(uFace==4)return normalize(vec3(p.x,-p.y,1));return normalize(vec3(-p.x,-p.y,-1));}
`;

// Terrain, baked once per world: r height, g moisture, b cloud, a fine grain.
export const BAKE = V + NOISE + FACE + `uniform vec3 uSeed;uniform float uLand;out vec4 o;void main(){vec3 d=faceDir(),q=d*1.25+uSeed;
 vec3 w=vec3(fbm(q*1.6,4),fbm(q*1.6+31.,4),fbm(q*1.6+57.,4));
 float c=fbm(q+w*.85,8)*2.5+uLand;
 float m=0.,a=.5;vec3 r=d*3.2+uSeed*2.+w*.5;for(int i=0;i<6;i++){float n=1.-abs(gn(r))*2.2;m+=a*n*n;r=r*2.1+3.7;a*=.5;}
 float belt=smoothstep(-.12,.35,fbm(d*2.1+uSeed*3.+w*.6,3));
 float h=c+m*belt*smoothstep(-.05,.35,c)*.75;
 float wet=fbm(d*2.3+uSeed*1.7+w,5)*1.6+.1;
 vec3 s=d*vec3(2.,3.4,2.)+uSeed*4.;vec3 sw=vec3(fbm(s,4),fbm(s+11.,4),fbm(s+23.,4));
 float cl=fbm(s*1.15+sw*1.5,7)*1.7;
 o=vec4(h,wet,cl,fbm(d*26.+uSeed,5)*2.);}`;

// What impacts leave behind, added into a cube map: r height change, g heat, b soot, a cloud cleared.
export const DECAL = V + NOISE + FACE + `uniform vec4 uAt[12];uniform vec4 uHow[12];uniform int uN;out vec4 o;void main(){vec3 d=faceDir();o=vec4(0);
 for(int i=0;i<uN;i++){float a=uAt[i].w,ang=acos(clamp(dot(d,uAt[i].xyz),-1.,1.));if(ang>a*7.+.05)continue;
  float x=ang/a;vec3 t=normalize(d-uAt[i].xyz*dot(d,uAt[i].xyz)+1e-5);float seed=uHow[i].w;
  float ray=gn(t*4.5+seed)+.6*gn(t*11.+seed);x*=1.+.16*gn(d*3.2/a+seed)+.06*gn(d*9./a);
  float bowl=x<1.?-(1.-pow(x,2.6)):0.;float peak=.55*exp(-x*x*22.);float rim=.42*exp(-pow((x-1.04)/.15,2.));float blanket=.14*exp(-max(x-1.,0.)*2.2)*step(1.,x)*(1.+ray);
  float fade=smoothstep(1.35,.55,a);
  o.r+=uHow[i].x*(bowl+(peak+rim)*fade+blanket*fade);
  float core=smoothstep(1.12,.25,x),spray=smoothstep(.1,.75,ray)*exp(-max(x-1.,0.)*1.1)*step(1.,x);
  o.g+=uHow[i].y*(core*(1.+.5*exp(-x*x*3.))+spray*.75+.25*exp(-pow((x-1.05)/.2,2.)));
  o.b+=uHow[i].z*(smoothstep(1.5,.6,x)+exp(-max(x-1.,0.)*.8)*smoothstep(-.1,.7,ray)*.9);
  o.a+=smoothstep(3.4,1.,x)*.9*uHow[i].z;}
 o=clamp(o,vec4(-3.,0,0,0),vec4(1.2,4.,1.5,1.));}`;
export const FLAT = V + `out vec4 o;void main(){o=vec4(1);}`;

const WORLD = `uniform samplerCube uBase,uDyn;uniform float uSea,uMelt,uR,uTime;`;
export const PLANET_VS = V + WORLD + `layout(location=0)in vec3 aD;uniform mat4 uVP;uniform mat3 uSpin;out vec3 vD,vP;
void main(){vec3 d=aD;float h=textureLod(uBase,d,1.).r+clamp(textureLod(uDyn,d,0.).r,-3.,1.2);float hot=textureLod(uDyn,d,0.).g+uMelt;
 h=mix(max(h,uSea),h*.6,smoothstep(.2,.5,hot));h=max(h,-2.2);vD=d;vP=d*(1.+h*.022);gl_Position=uVP*vec4(uSpin*vP*uR,1);}`;
const SHOCK = `uniform vec4 uShock[6];uniform vec2 uShockI[6];uniform vec4 uLight[6];uniform vec3 uLightC[6];uniform vec3 uCam,uL;`;
export const PLANET_FS = V + NOISE + HEAT + WORLD + SHOCK + `uniform int uKind;uniform float uCloudSpin;in vec3 vD,vP;out vec4 o;
float H(vec3 d){return texture(uBase,d).r+clamp(texture(uDyn,d).r,-3.,1.2);}
vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
void main(){vec3 d=normalize(vD);vec4 b=texture(uBase,d),y=texture(uDyn,d);float h=b.r+clamp(y.r,-3.,1.2);
 float crack=1.-abs(gn(d*15.+uTime*.004))*2.4;crack=max(crack,(1.-abs(gn(d*41.))*2.6)*.8);
 float base=uMelt*(1.+.35*b.a);if(uKind==3)base+=smoothstep(.12,-.35,h)*.95;
 float raw=y.g+base;
 float hot=raw*mix(.22+.9*crack*crack*step(0.,crack),1.,smoothstep(.55,1.7,raw));
 vec3 t1=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),t2=cross(d,t1);float e=.0022;
 vec2 g=vec2(H(d+t1*e)-H(d-t1*e),H(d+t2*e)-H(d-t2*e))/(2.*e);
 float water=smoothstep(.012,-.012,h-uSea)*smoothstep(.3,.08,raw);
 vec3 nl=normalize(d-(t1*g.x+t2*g.y)*.036);
 vec2 wv=vec2(gn(d*70.+uTime*.2),gn(d*70.+9.-uTime*.2))*.018;vec3 nw=normalize(d+t1*wv.x+t2*wv.y);vec3 n=normalize(mix(nl,nw,water));
 vec3 eye=normalize(uCam-vP*uR);float ndl=dot(n,uL),day=dot(d,uL),slope=1.-dot(nl,d);
 float lat=abs(d.y)+b.a*.05;vec3 col;
 float up=h+(uKind==0?0.:1.);
 if(uKind==1){col=mix(vec3(.23,.075,.032),vec3(.47,.2,.085),smoothstep(-.5,.5,h+b.a*.3));col=mix(col,vec3(.13,.055,.035),smoothstep(.1,.6,b.g)*.75);col=mix(col,vec3(.6,.36,.2),smoothstep(.5,1.1,h));col=mix(col,vec3(.8,.78,.76),smoothstep(.91,.94,lat));col*=.55;}
 else if(uKind==2){col=mix(vec3(.42,.56,.68),vec3(.82,.88,.93),smoothstep(-.3,.4,h+b.a*.2));float cr=smoothstep(.8,.98,1.-abs(gn(d*5.+b.a*.4))*2.);col=mix(col,vec3(.33,.16,.1),cr*.6);col*=.5;}
 else if(uKind==3){col=mix(vec3(.012,.011,.011),vec3(.04,.033,.03),smoothstep(-.2,.8,h+b.a*.3));}
 else{float wet=b.g+.35*(1.-smoothstep(.05,.3,abs(lat-.02)))-.75*(1.-smoothstep(.05,.16,abs(lat-.4)));
  vec3 green=mix(vec3(.028,.075,.018),vec3(.07,.115,.028),.5+.5*b.a),sand=mix(vec3(.42,.28,.13),vec3(.3,.17,.08),.5+.5*b.a);
  col=mix(sand,green,smoothstep(-.15,.4,wet+b.a*.12));col=mix(col,vec3(.11,.1,.055),smoothstep(.55,.75,lat)*.8);
  col=mix(col,vec3(.16,.125,.095),smoothstep(.3,.65,up+slope*.8+b.a*.1));
  col=mix(col,vec3(.36,.31,.2),smoothstep(.035,.0,up)*.5);
  col=mix(col,vec3(.8,.84,.88),smoothstep(.0,.1,up*.55+lat-1.02+b.a*.05+.18*smoothstep(.6,1.,lat)));}
 col=mix(col,mix(vec3(.05,.036,.028),vec3(.15,.11,.08),.5+.5*b.a),clamp(y.b,0.,1.)*.82);
 col=mix(col,vec3(.012,.01,.01),smoothstep(.1,.35,raw)*.9);
 float deep=smoothstep(0.,-.45,h-uSea);vec3 sea=mix(vec3(.012,.11,.14),vec3(.002,.012,.04),pow(deep,.55));
 if(uKind==0&&lat>.9){sea=mix(sea,vec3(.75,.8,.84),smoothstep(.9,.93,lat+b.a*.03));}
 col=mix(col,sea,water);
 vec3 cd=rotY(normalize(d+uL*.02),uCloudSpin);float cs=uKind==0?smoothstep(.1,.6,texture(uBase,cd).b)*(1.-clamp(y.a,0.,1.))*(1.-smoothstep(0.,.3,uMelt)):0.;
 vec3 sun=vec3(1.,.95,.88)*2.9*mix(vec3(1.,.32,.1),vec3(1),smoothstep(-.02,.3,day))*smoothstep(-.06,.16,day)*(1.-.6*cs);
 vec3 lit=col*(max(ndl,0.)*sun+vec3(.010,.014,.024)+vec3(.03,.05,.09)*smoothstep(-.1,.5,day));
 vec3 hv=normalize(uL+eye);float nh=max(dot(nw,hv),0.),fr=pow(1.-max(dot(nw,eye),0.),5.);
 lit+=water*sun*(pow(nh,320.)*.9+pow(nh,50.)*.04)*(.25+fr);lit+=water*fr*vec3(.1,.17,.27)*smoothstep(-.1,.4,day);
 if(uKind==2)lit+=sun*pow(max(dot(nl,hv),0.),40.)*.25;
 for(int i=0;i<6;i++){vec3 q=uLight[i].xyz-vP*uR;float r2=dot(q,q);lit+=(col*.9+.02)*uLightC[i]*max(dot(n,q/sqrt(r2+1e-4)),0.)*uLight[i].w/(r2+.012);}
 lit+=glow(hot);
 for(int i=0;i<6;i++){if(uShockI[i].x<=0.)continue;float an=acos(clamp(dot(d,uShock[i].xyz),-1.,1.)),w=an-uShock[i].w;
  lit+=vec3(1.5,.75,.35)*uShockI[i].x*(exp(-w*w*2600.)+.28*exp(-w*w*160.)*step(w,0.));}
 o=vec4(lit,1);}`;

export const CLOUD_VS = V + `layout(location=0)in vec3 aD;uniform mat4 uVP;uniform mat3 uSpin;uniform float uR;out vec3 vD;void main(){vD=aD;gl_Position=uVP*vec4(uSpin*aD*uR*1.014,1);}`;
export const CLOUD_FS = V + WORLD + SHOCK + `uniform float uCloudSpin,uCover;in vec3 vD;out vec4 o;
vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
float C(vec3 d){vec4 b=texture(uBase,rotY(d,uCloudSpin));return b.b+b.a*.06;}
void main(){vec3 d=normalize(vD);float c=C(d),clear=texture(uDyn,d).a,push=0.;
 for(int i=0;i<6;i++){if(uShockI[i].x<=0.)continue;float an=acos(clamp(dot(d,uShock[i].xyz),-1.,1.)),w=an-uShock[i].w;push+=uShockI[i].x*(exp(-w*w*500.)*.35-.8*smoothstep(.0,-.12,w)*smoothstep(-.9,-.1,w));}
 float a=smoothstep(.1,.62,c+push*.5)*(1.-clamp(clear,0.,1.))*uCover;
 float relief=(c-C(normalize(d+uL*.012)))*2.2;float day=dot(d,uL);
 vec3 sun=vec3(2.3)*mix(vec3(1.,.36,.13),vec3(1.),smoothstep(-.02,.3,day))*smoothstep(-.06,.25,day);
 vec3 col=vec3(.82)*(sun*(.42+.5*max(day,0.)+relief)+vec3(.012,.016,.026));col=max(col,0.);
 for(int i=0;i<6;i++){vec3 q=uLight[i].xyz-d;col+=.5*uLightC[i]*uLight[i].w/(dot(q,q)+.03);}
 a*=.93;o=vec4(col*a,a);}`;

// Air: march the view ray through a thin exponential shell lit by the sun.
export const AIR_VS = V + `layout(location=0)in vec3 aD;uniform mat4 uVP;uniform mat3 uSpin;uniform float uR;out vec3 vP;void main(){vP=aD*1.16;gl_Position=uVP*vec4(uSpin*vP*uR,1);}`;
export const AIR_FS = V + `uniform vec3 uCam,uL,uBeta;uniform float uR;in vec3 vP;out vec4 o;
vec2 hit(vec3 a,vec3 d,float r){float b=dot(a,d),c=dot(a,a)-r*r,q=b*b-c;if(q<0.)return vec2(1e9,-1e9);q=sqrt(q);return vec2(-b-q,-b+q);}
void main(){vec3 ro=uCam/uR,rd=normalize(vP-ro);vec2 s=hit(ro,rd,1.14);if(s.y<0.)discard;vec2 g=hit(ro,rd,1.);float a=max(s.x,0.),z=s.y;if(g.x>0.&&g.x<1e8)z=min(z,g.x);
 const int N=14;float dt=(z-a)/float(N);vec3 sum=vec3(0);float od=0.;float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
 for(int i=0;i<N;i++){vec3 p=ro+rd*(a+dt*(float(i)+j));float r=length(p),mu=dot(p,uL)/r,den=exp(-max(r-1.,0.)/.022);od+=den*dt;
  float sod=den*.022/(max(mu,0.)+.06)*exp(min(-mu*14.,6.));vec3 q=p-uL*min(dot(p,uL),0.);float sh=mu>0.?1.:smoothstep(.985,1.02,length(q));
  sum+=den*dt*sh*exp(-uBeta*(sod+od));}
 float m=dot(rd,uL);vec3 col=sum*uBeta*9.*(.0597*(1.+m*m)+.02*pow(max(m,0.),24.));
 vec3 T=exp(-uBeta*od);o=vec4(col,(1.-dot(T,vec3(.34)))*.55);}`;

export const SKY = V + NOISE + `uniform mat3 uInv;uniform vec2 uTan;uniform vec3 uL;uniform samplerCube uNeb;in vec2 uv;out vec4 o;
void main(){vec2 p=uv*2.-1.;vec3 d=normalize(uInv*vec3(p*uTan,-1.));vec3 c=texture(uNeb,d).rgb;
 for(int k=0;k<2;k++){float f=k==0?38.:90.;vec3 q=d*f,i=floor(q);vec3 r=h3(i+float(k)*50.)*.5+.5;vec3 s=normalize(i+.2+.6*r);float w=length(cross(d,s))*f;float b=pow(r.x,k==0?26.:16.)*(k==0?5.:1.6);c+=b*exp(-w*w*(k==0?420.:130.))*mix(vec3(1.,.75,.5),vec3(.65,.8,1.),r.y);}
 float m=max(dot(d,uL),0.);c+=vec3(1.,.95,.85)*(smoothstep(.9994,.9998,m)*60.+pow(m,900.)*1.6+pow(m,60.)*.08);o=vec4(c,1);}`;
export const NEBULA = V + NOISE + FACE + `out vec4 o;void main(){vec3 d=faceDir();vec3 ax=normalize(vec3(.35,.8,-.4));float b=dot(d,ax)+fbm(d*2.,4)*.35;float band=exp(-b*b*9.);float n=fbm(d*3.+fbm(d*2.+5.,4),7);
 float dust=smoothstep(-.05,.3,fbm(d*5.+9.,6));vec3 c=vec3(.0035,.0045,.008)+band*(.5+n)*vec3(.030,.026,.030)*(1.-.75*dust)+band*band*max(n,0.)*vec3(.035,.018,.012)+max(fbm(d*1.6+40.,5),0.)*vec3(.004,.008,.016);o=vec4(max(c,0.),1);}`;

// Rocks, moons and planet chunks share one mesh, pushed about by noise.
export const ROCK_VS = V + NOISE + `layout(location=0)in vec3 aD;layout(location=1)in vec4 iP;layout(location=2)in vec4 iQ;uniform mat4 uVP;uniform float uTime;out vec3 vD,vW;out vec4 vQ;flat out mat3 vM;
mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t);vec3 k=a*(1.-c);return mat3(k.x*a+vec3(c,s*a.z,-s*a.y),k.y*a+vec3(-s*a.z,c,s*a.x),k.z*a+vec3(s*a.y,-s*a.x,c));}
void main(){float kind=iQ.z;vec3 d=aD;float lump=kind==1.?.02:.34;vec3 sq=kind==1.?vec3(1):vec3(1.)+.22*sin(iQ.x*vec3(3.,5.,7.));
 float n=gn(d*1.7+iQ.x)+.5*gn(d*3.9+iQ.x);vec3 p=d*sq*(1.+lump*n);vM=rot(normalize(sin(iQ.x*vec3(1.3,2.7,4.1))+.01),iQ.w);vD=d;vQ=iQ;vW=iP.xyz+vM*p*iP.w;gl_Position=uVP*vec4(vW,1);}`;
export const ROCK_FS = V + NOISE + HEAT + `uniform vec3 uCamW,uLW;uniform vec4 uPl;in vec3 vD,vW;in vec4 vQ;flat in mat3 vM;out vec4 o;
float bowl(vec3 d,float f){vec3 q=d*f,i=floor(q-.5);float b=0.;for(int x=0;x<=1;x++)for(int y=0;y<=1;y++)for(int z=0;z<=1;z++){vec3 c=i+vec3(x,y,z),r=h3(c+vQ.x)*.5+.5;float w=distance(q,c+r),s=.14+.3*r.x;b+=w<s?-(1.-w*w/(s*s)):.35*exp(-(w-s)*12.);}return b/f;}
float B(vec3 d){if(vQ.z==1.)return bowl(d,4.)*.55+bowl(d,10.)*.45+fbm(d*9.+vQ.x,3)*.05;return .30*gn(d*1.7+vQ.x)+.17*gn(d*3.9+vQ.x)+.10*gn(d*9.+vQ.x)+.06*gn(d*21.+vQ.x);}
void main(){vec3 d=normalize(vD);float b=B(d),e=.015;vec3 t1=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),t2=cross(d,t1);vec3 n=normalize(d-(t1*(B(d+t1*e)-b)+t2*(B(d+t2*e)-b))/e*(vQ.z==1.?1.5:1.1));n=normalize(vM*n);
 float g=.5+.5*gn(d*6.+vQ.x);vec3 col=vQ.z==1.?mix(vec3(.12),vec3(.27,.26,.245),smoothstep(-.3,.35,fbm(d*1.9+vQ.x,4)+.1)):vQ.z==2.?mix(vec3(.5,.62,.7),vec3(.8,.87,.9),g):mix(vec3(.075,.062,.053),vec3(.19,.155,.125),g);
 vec3 eye=normalize(uCamW-vW);vec3 c=col*(max(dot(n,uLW),0.)*3.2*shade(vW-uPl.xyz,uLW,uPl.w)+.02);
 float cr=1.-abs(gn(d*4.5+vQ.x))*2.2;cr=max(cr,.75-abs(gn(d*11.+vQ.x))*2.);float t=vQ.y;c*=1.-smoothstep(.2,.8,t)*.8;c+=glow(t*mix(.18+1.0*max(cr,0.)*max(cr,0.),1.1,smoothstep(1.,2.6,t)));
 c+=vec3(2.,.8,.2)*smoothstep(1.5,3.,t)*pow(1.-max(dot(d,eye),0.),2.)*.3;o=vec4(c,1);}`;

// The same for chunks, cheaper, since hundreds of them overlap.
export const CHUNK_FS = V + NOISE + HEAT + `uniform vec3 uCamW,uLW;uniform vec4 uPl;in vec3 vD,vW;in vec4 vQ;flat in mat3 vM;out vec4 o;
void main(){vec3 d=normalize(vD);float a=gn(d*3.1+vQ.x),b=gn(d*8.+vQ.x);vec3 f=normalize(cross(dFdx(vW),dFdy(vW)));vec3 n=normalize(f+vM*d*.8+.35*b);
 vec3 col=mix(vec3(.075,.062,.053),vec3(.19,.155,.125),.5+a);vec3 c=col*(max(dot(n,uLW),0.)*3.2*shade(vW-uPl.xyz,uLW,uPl.w)+.02);float t=vQ.y,cr=max(max(1.-abs(a)*2.6,.8-abs(b)*2.6),0.);
 c*=1.-smoothstep(.2,.8,t)*.8;c+=glow(t*mix(.2+cr*cr,1.05,smoothstep(1.,2.6,t)));o=vec4(c,1);}`;

// Particles live on the GPU. Transform feedback moves all of them under gravity each frame.
export const PSIM_VS = V + `layout(location=0)in vec4 aP;layout(location=1)in vec4 aV;layout(location=2)in vec4 aK;uniform float uDt,uM,uRad;uniform vec4 uMoon[6];out vec4 vP,vV;
void main(){vec3 p=aP.xyz,v=aV.xyz;float life=aP.w,t=aV.w;if(life>0.){float r=length(p);vec3 a=-p*uM/(max(r,.35)*max(r,.35)*max(r,.35));
 for(int i=0;i<6;i++){vec3 q=uMoon[i].xyz-p;float r2=dot(q,q)+.004;a+=q*uMoon[i].w/(r2*sqrt(r2));}
 float k=aK.y;if(k==1.){a*=.12;v*=exp(-2.2*uDt);}
 else if(k==4.)v*=exp(-1.2*uDt);
 if(k==3.)a=vec3(0);
 v+=a*uDt;p+=v*uDt;float cool=k==2.?.35:k==1.?1.1:.42;t*=exp(-cool*uDt);life-=uDt;
 if(uRad>.05&&k!=3.&&length(p)<uRad*(k==1.?1.005:.995))life=0.;if(r>16.)life=0.;}
 vP=vec4(p,life);vV=vec4(v,t);gl_Position=vec4(0);}`;
export const NULL_FS = V + 'out vec4 o;void main(){o=vec4(0);}';
// Each one is a soft quad, stretched along its motion.
export const PART_VS = V + HEAT + `layout(location=0)in vec4 aP;layout(location=1)in vec4 aV;layout(location=2)in vec4 aK;uniform mat4 uVP;uniform vec3 uCamW,uLW,uRight,uUp;uniform float uPx,uRad,uPR;out vec2 q;out vec4 c;flat out vec2 k;
void main(){vec2 u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=u;k=aK.yz;vec3 p=aP.xyz;float life=aP.w;if(life<=0.){gl_Position=vec4(2,2,2,1);c=vec4(0);return;}
 float age=1.-life/aK.w,kind=aK.y,t=aV.w,s=aK.x;vec3 toC=uCamW-p;float dist=length(toC);float sun=shade(p,uLW,uRad);vec3 col;float a;float fade=smoothstep(0.,.25,life/aK.w);
 vec3 side,upv;float grow=1.;
 if(kind==1.){grow=1.+3.2*sqrt(age);col=vec3(.30,.25,.21)*(sun*2.2+.015)*(.6+.8*aK.z)+glow(t)*.5;a=.30*(1.-age)*(1.-age)*smoothstep(0.,.06,age);col*=a;}
 else if(kind==3.){grow=1.+age*1.4;float f=pow(1.-age,2.5);col=mix(vec3(1.,.42,.12),vec3(1.,.9,.75),f)*f*t;a=0.;}
 else if(kind==5.){grow=1.+2.*age;col=vec3(.55,.75,1.)*(sun*.9+.1)*(1.-age)*.10;a=0.;}
 else{vec3 dust=mix(vec3(.30,.25,.2),vec3(.55,.5,.44),aK.z)*(sun*2.+.008);a=.62*fade;col=(dust*a+glow(t)*(.35+.9*aK.z*aK.z))*fade;a*=1.-smoothstep(.2,.8,t)*.8;}
 float w=s*grow;float mn=uPx*dist*.75;float dim=1.;if(w<mn){dim=clamp(w/mn,.12,1.);dim*=dim;w=mn;col*=dim;a*=dim;}
 w=min(w,dist*.12);{float nr=kind==3.?1.:smoothstep(.5,1.4,dist);col*=nr;a*=nr;}
 vec3 f=toC/dist;side=uRight*w;upv=uUp*w;
 if(kind==0.||kind==4.||kind==2.){vec3 vv=aV.xyz-f*dot(aV.xyz,f);float sp=length(vv);if(sp>.02){vec3 dir=vv/sp;float st=kind==2.?0.:min(sp*.022*smoothstep(.1,.9,t),.1);upv=dir*(w+st);side=normalize(cross(dir,f))*w;col*=w/(w+st*.45);}}
 c=vec4(col,a);gl_Position=uVP*vec4(p+side*u.x+upv*u.y,1);}`;
export const PART_FS = V + NOISE + `in vec2 q;in vec4 c;flat in vec2 k;out vec4 o;void main(){float r=dot(q,q);if(r>1.)discard;float f;if(k.x==1.){float n=gn(vec3(q*2.2,k.y*40.))+.5*gn(vec3(q*5.,k.y*40.));f=smoothstep(1.,.1,r+n*.55)*(1.-r);}else if(k.x==3.)f=pow(1.-r,3.)*.35+exp(-r*14.);else f=(1.-r)*(1.-r);o=c*f;}`;

// Aim line
export const LINE_VS = V + `layout(location=0)in vec4 aP;uniform mat4 uVP;uniform float uDot;out float t;void main(){t=aP.w;gl_Position=uVP*vec4(aP.xyz,1);gl_PointSize=uDot;}`;
export const LINE_FS = V + `in float t;uniform vec3 uC;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float a=(.95-.8*t)*smoothstep(1.,.5,dot(q,q));o=vec4(uC*a,a);}`;

export const DOWN = V + `uniform sampler2D uT;uniform vec2 uPix;uniform float uFirst;in vec2 uv;out vec4 o;vec3 s(vec2 d){vec3 c=min(texture(uT,uv+d*uPix).rgb,vec3(40));if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l);c/=1.+l*.04;}return c;}
void main(){o=vec4(s(vec2(0))*.25+(s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1)))*.125+(s(vec2(2,0))+s(vec2(-2,0))+s(vec2(0,2))+s(vec2(0,-2)))*.0625,1);}`;
export const UP = V + `uniform sampler2D uT;uniform vec2 uPix;in vec2 uv;out vec4 o;void main(){vec3 c=texture(uT,uv).rgb*.25;for(int i=0;i<4;i++){vec2 d=vec2(i<2?1:-1,(i&1)==0?1:-1);c+=texture(uT,uv+d*uPix).rgb*.125;}c+=(texture(uT,uv+vec2(uPix.x*1.5,0)).rgb+texture(uT,uv-vec2(uPix.x*1.5,0)).rgb+texture(uT,uv+vec2(0,uPix.y*1.5)).rgb+texture(uT,uv-vec2(0,uPix.y*1.5)).rgb)*.0625;o=vec4(c,1);}`;
export const FINAL = V + `uniform sampler2D uT,uB;uniform float uWhite;uniform vec2 uPix;in vec2 uv;out vec4 o;
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 c=uv-.5;vec3 col=texture(uT,uv).rgb+texture(uB,uv).rgb*.085;col*=1.-.45*dot(c,c);col+=uWhite*vec3(1.,.86,.68);col=pow(aces(col*.78),vec3(1./2.2));
 col+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;o=vec4(col,1);}`;
