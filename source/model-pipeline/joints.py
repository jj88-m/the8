import trimesh, numpy as np, json
D='/home/claude/bp3d/repo/assets/BodyParts3D_data/stl/'
L=lambda i: trimesh.load(D+i+'.stl').vertices
def sphere(P):
    A=np.c_[2*P, np.ones(len(P))]; b=(P**2).sum(1); c=np.linalg.lstsq(A,b,rcond=None)[0]; return c[:3]
def head_of(V, top=True, medial_sign=1, span=45):
    z=V[:,2]; P=V[z>z.max()-span] if top else V[z<z.min()+span]
    # medial half (towards body midline x=0)
    m=np.abs(P[:,0])<np.median(np.abs(P[:,0])); return sphere(P[m])
J={}
for side,s in (('R',-1),('L',1)):
    fem=L({'R':'FMA24474','L':'FMA24475'}[side]); hum=L({'R':'FMA23130','L':'FMA23131'}[side])
    tib=L({'R':'FMA24477','L':'FMA24478'}[side]); tal=L({'R':'FMA24482','L':'FMA24483'}[side])
    rad=L({'R':'FMA23464','L':'FMA23465'}[side]); uln=L({'R':'FMA23467','L':'FMA23468'}[side])
    mid=L({'R':'FMA24461','L':'FMA23955'}[side]); mt=L({'R':'FMA24507','L':'FMA24508'}[side])
    J['hip'+side]=head_of(fem)
    J['knee'+side]=(fem[fem[:,2]<fem[:,2].min()+25].mean(0)+tib[tib[:,2]>tib[:,2].max()-20].mean(0))/2
    J['ankle'+side]=tal.mean(0)
    J['shoulder'+side]=head_of(hum)
    J['elbow'+side]=hum[hum[:,2]<hum[:,2].min()+25].mean(0)
    J['wrist'+side]=(rad[rad[:,2]<rad[:,2].min()+12].mean(0)+uln[uln[:,2]<uln[:,2].min()+12].mean(0))/2
    J['finger'+side]=mid[mid[:,2].argmin()]
    J['toe'+side]=mt[mt[:,1].argmin()]
c7=L('FMA12525'); J['neck']=c7.mean(0)
sk=trimesh.load(D+'FMA7163.stl').vertices; J['top']=np.array([0,sk[:,1].mean(),sk[:,2].max()])
for k,v in J.items(): print(k, np.round(v,1))
H=(J['hipR']+J['hipL'])/2; S=(J['shoulderR']+J['shoulderL'])/2
seg=lambda a,b: np.linalg.norm(J[a]-J[b])
print('torso',np.linalg.norm(S-H),'upper arm',seg('shoulderR','elbowR'),'forearm',seg('elbowR','wristR'),'thigh',seg('hipR','kneeR'),'shin',seg('kneeR','ankleR'),'shoulder half',abs(J['shoulderR'][0]),'hip half',abs(J['hipR'][0]),'ankle height',J['ankleR'][2])
json.dump({k:v.tolist() for k,v in J.items()},open('/home/claude/bp3d/build/joints.json','w'),indent=1)
