import csv,re,json
R='/home/claude/bp3d/repo/assets/BodyParts3D_data/'
have=set(open('/home/claude/bp3d/have.txt').read().split())
names={}
for r in csv.reader(open(R+'parts_list_e.txt'),delimiter='\t'):
    if len(r)>=2: names[r[0]]=r[1]
for r in csv.reader(open(R+'composite_parts.txt'),delimiter='\t'):
    if len(r)>=4: names.setdefault(r[2],r[3])
# group rules (first match wins): regex -> group
RULES=[
 (r'pectoralis major','pecs'),(r'clavicular part of .*deltoid','fdelts'),(r'acromial part of .*deltoid','sdelts'),(r'spinal part of .*deltoid','rdelts'),
 (r'trapezius|rhomboid|levator scapulae','traps'),(r'latissimus|teres major','lats'),(r'infraspinatus|teres minor','rdelts'),(r'serratus anterior','serratus'),
 (r'rectus abdominis|external oblique','abs'),(r'iliocostalis (lumborum|thoracis)|longissimus thoracis','lowback'),
 (r'gluteus (maximus|medius)|tensor fasciae latae','glutes'),
 (r'biceps brachii|brachialis|coracobrachialis','biceps'),(r'triceps brachii','triceps'),
 (r'brachioradialis|extensor carpi|extensor digitorum$|extensor digiti minimi$|flexor carpi|palmaris longus|pronator teres|flexor digitorum superficialis|extensor pollicis|extensor indicis|flexor digitorum profundus|flexor pollicis longus','forearms'),
 (r'rectus femoris|vastus|sartorius','quads'),(r'adductor (longus|magnus|brevis)|gracilis','adductors'),
 (r'biceps femoris|semitendinosus|semimembranosus','hamstrings'),(r'gastrocnemius|soleus|calcaneal tendon','calves'),
 (r'tibialis anterior|fibularis (longus|brevis)|extensor digitorum longus|extensor hallucis longus','shin'),
 (r'sternocleidomastoid','neck'),
]
BONE=r'(rib$|costal cartilage|body of sternum|clavicle|scapula|humerus|radius|ulna|metacarpal|phalanx of .*(finger|thumb)|hip bone|sacrum|lumbar vertebra|thoracic vertebra|cervical vertebra|femur|patella|tibia$|fibula$|calcaneus|talus|cuboid|navicular bone of|cuneiform|metatarsal|phalanx of .*toe|iliotibial tract)'
sel={}
for i in sorted(have):
    n=names.get(i,'')
    if re.search(r'^(left|right) .*(temporal bone|parietal)|papillary|gyrus|colliculus|longus colli|capitis|intercostal|masseter|temporalis|platysma|hyoid',n): continue
    g=None
    for rx,gg in RULES:
        if re.search(rx,n): g=gg; break
    if g: sel[i]={'name':n,'group':g,'kind':'muscle'}
    elif re.search(BONE,n): sel[i]={'name':n,'group':'bone','kind':'bone'}
sel['FMA7163']={'name':'skin','group':'skin','kind':'skin'}
json.dump(sel,open('/home/claude/bp3d/build/selection.json','w'),indent=1)
import collections
print(len(sel), collections.Counter(v['group'] for v in sel.values()))
open('/home/claude/bp3d/build/paths.txt','w').write('\n'.join(f'assets/BodyParts3D_data/stl/{i}.stl' for i in sel))
# NOTE (v3): neck muscles (scalenes, splenius, semispinalis capitis, longissimus capitis, strap muscles, longus colli/capitis),
# hyoid, cervical vertebrae and trachea were added to selection.json by hand after this script ran.
