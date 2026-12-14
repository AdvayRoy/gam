"""Sirocco mesh foundry. Run with CPython + Blender's bpy wheel.
Coordinates already use browser axes (metres, Y up, nose toward -Z).
"""
import json
import random
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

random.seed(118)
bpy.ops.wm.read_factory_settings(use_empty=True)
models = {}
parts = {}


def solid(color, vertices, faces, bevel=0, smooth=False):
    mesh = bpy.data.meshes.new(color)
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel,
                        segments=3, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for face in bm.faces:
        face.smooth = smooth
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.calc_loop_triangles()
    p, n = parts.setdefault(color, ([], []))
    for tri in mesh.loop_triangles:
        for i in tri.vertices:
            v = mesh.vertices[i]
            p.extend(round(x, 4) for x in v.co)
            n.extend(round(x, 3) for x in (v.normal if smooth else tri.normal))
    bpy.data.meshes.remove(mesh)


def save(name):
    models[name] = parts.copy()
    parts.clear()


def loft(color, rings, bevel=0, smooth=False):
    m = len(rings[0])
    last = m * (len(rings)-1)
    faces = [list(range(m)), list(range(last, last+m))]
    for start in range(0, last, m):
        for k in range(m):
            a, b = start+k, start+(k+1) % m
            faces.append((a, b, b+m, a+m))
    solid(color, sum(rings, []), faces, bevel, smooth)


def box(c, x, y, z, w, h, d, b=0):
    loft(c, [[(x+i*w/2, y+j*h/2, z+k*d/2)
              for i, j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for k in [-1,1]], b)


def lathe(c, x, z, profile, count=16, smooth=False):
    loft(c, [[(x+w*cos(a*tau/count), y, z+d*sin(a*tau/count))
              for a in range(count)] for y, w, d in profile], smooth=smooth)


def rod(c, a, b, r, sides=8, end=None):
    a, b = Vector(a), Vector(b)
    u = (b-a).orthogonal().normalized()
    v = (b-a).cross(u).normalized()
    loft(c, [[tuple(p + radius*(u*cos(i*tau/sides)+v*sin(i*tau/sides)))
              for i in range(sides)] for p, radius in [(a,r),(b,end or r)]])


def coach(name, height, tail, nose, waist):
    # Cross-sections from splitter through shoulders and rear haunches.
    def section(z, w, y, bottom):
        pts = [(0,bottom),(.83,bottom),(.935,bottom+.136),(1,y-.11),
               (.964,y-.035),(.848,y+.018),(.54,y-.038),(0,y-.046)]
        return [(u*w,v,z) for u,v in pts+ [(-u,v) for u,v in pts[-2:0:-1]]]
    loft('paint', [section(*p) for p in [
        (-2.34,.75,nose-.07,.18),(-2.22,.94,nose,.14),(-1.85,1.01,waist-.06,.15),
        (-1.42,1.056,waist+.04,.16),(-1,.992,waist-.025,.14),(-.35,.96,waist-.065,.14),
        (.53,.97,waist-.04,.14),(1.1,1.045,waist+.02,.16),(1.55,1.074,waist+.084,.17),
        (2.12,1.0,tail,.2),(2.3,.92,tail-.04,.23)]], .023, True)
    rear = 1.51 if name=='dune' else .63 if name=='riva' else .85
    top = height
    def arch(y, w, front, back):
        return [(-w*.78,y,front), (w*.78,y,front), (w,y,front+.35),
                (w,y,back-.27),(w*.82,y,back),(-w*.82,y,back),
                (-w,y,back-.27),(-w,y,front+.35)]
    loft('glass',[arch(waist-.13,.92,-1.38,1.92),arch(top-.065,.732,-.43,rear)],.042)
    loft('paint',[arch(top-.075,.746,-.45,rear+.03),arch(top,.66,-.355,rear-.06)],.025)
    for s in [-1,1]:
        rod('paint',(s*.885,waist-.062,-1.05),(s*.713,top-.048,-.137),.037)
        rod('paint',(s*.91,waist,1.53),(s*.698,top-.05,rear-.21),.084,8,.044)
        rod('carbon',(s*.904,waist-.04,.32),(s*.727,top-.06,.32),.037)
        box('carbon',s*.97,.17,0,.093,.115,2,.027)
        box('carbon',s*.97,waist-.18,.48,.045,.035,.21,.015)
        box('carbon',s*1.0,waist,-.69,.29,.047,.085,.018)
        box('paint',s*1.12,waist+.056,-.66,.224,.132,.217,.054)
        box('mirror',s*1.12,waist+.054,-.551,.177,.088,.008,.003)
        for z in [-1.45,1.45]:
            rod('rubber',(s*.93,.382,z),(s*1.055,.382,z),.419,32)
        box('carbon',s*.65,nose-.2,-2.303,.47,.24,.085,.04)
        for i in range(3):
            box('steel',s*.65,nose-.14-i*.05,-2.35,.37,.009,.02)
        box('white',s*.646,nose-.064,-2.315,.45,.044,.054,.015)
        box('white',s*.851,nose-.115,-2.31,.04,.134,.054,.012)
        box('carbon',s*.68,.411,2.28,.432,.255,.092,.033)
        for k in range(7):
            box('steel',s*(.515+k*.055),.411,2.332,.009,.181,.01)
        for k in [0,.15]:
            x = s*(.631+k)
            rod('steel',(x,.282,2.21),(x,.282,2.405),.072,20)
            rod('rubber',(x,.282,2.406),(x,.282,2.41),.056,20)
        for k in range(3):
            box('red',s*(.61+.098*k),tail-.145,2.347,.042,.109,.016,.008)
            box('white',s*(.61+.098*k),tail-.145,2.356,.009,.068,.005)
        rod('carbon',(s*.985,.24,.96),(s*.99,waist-.151,.77),.076,8,.121)
        rod('paint',(s*.998,.241,.986),(s*1.012,waist-.186,.665),.047)
        rod('carbon',(s*.41,.367,2.301),(s*.864,.339,2.327),.055,6)
        rod('carbon',(s*.41,.367,2.301),(s*.224,.45,2.309),.054,6)
    for z in [-2.315,2.313]:
        box('carbon',0,.166,z,1.89,.078,.188,.029)
    box('carbon',0,nose-.257,-2.351,.81,.19,.077,.029)
    box('carbon',0,tail-.164,2.302,1.808,.213,.071,.029)
    box('red',0,tail-.112,2.344,1.71,.024,.013)
    box('carbon',0,.286,2.274,1.74,.206,.119,.03)
    box('carbon',0,.526,2.303,.62,.229,.054,.026)
    box('steel',0,tail-.188,2.348,.119,.036,.011,.004)
    box('rubber',0,tail-.187,2.356,.067,.02,.01)
    box('red',0,.274,2.361,.186,.026,.015)
    for i in range(-3,4):
        box('rubber',i*.131,.19,2.354,.028,.12,.166)
    if name in ['sol','riva']:
        for i in range(6):
            z = rear+.18+i*.138
            y = top-.075-(z-rear)*(top-waist+.03)/(1.92-rear)
            box('carbon',0,y,z,1.32,.036,.111,.014)
        for s in [-1,1]:
            box('carbon',s*.566,tail+.035,2.068,.049,.19,.14,.015)
        box('carbon',0,tail+.146,2.089,1.978,.053,.229,.023)
    else:
        box('red',0,top-.092,rear+.04,.64,.026,.045)
        for s in [-1,1]:
            box('steel',s*.59,top+.012,.472,.04,.05,1.64,.02)
    save(name)


coach('sol',1.25,.91,.655,.864)
coach('riva',1.385,.95,.769,.93)
coach('dune',1.81,1.12,.953,1.074)
coach('taxi',1.515,.995,.784,.964)
rod('rubber',(-.142,0,0),(.142,0,0),.37,40)
for s in [-1,1]:
    def rim(c, a, b, r):
        rod(c,(s*a,0,0),(s*b,0,0),r,36)
    rim('steel',.141,.146,.296)
    rim('rubber',.146,.149,.28)
    rim('brake',.15,.154,.227)
    for i in range(10):
        a = tau*i/10
        rod('alloy',(s*.174,.06*cos(a),.06*sin(a)),
            (s*.155,.281*cos(a+.21),.281*sin(a+.21)),.023,6,.012)
    rim('carbon',.16,.184,.081)
    rim('steel',.184,.189,.038)
save('wheel')

# Driver's instrument binnacle, centre console, seats and windshield frame
box('carbon',0,.775,-.921,1.84,.275,.55,.09)
box('leather',0,.714,-.657,1.75,.165,.092,.029)
box('steel',0,.778,-.606,1.69,.014,.018)
for s in [-1,1]:
    box('leather',s*.425,.417,.056,.565,.171,.58,.079)
    box('leather',s*.425,.692,.36,.577,.685,.16,.072)
    box('carbon',s*.425,1.054,.368,.315,.23,.14,.062)
    box('carbon',s*.893,.645,0,.11,.46,1.551,.052)
    rod('carbon',(s*.855,.83,-1.12),(s*.64,1.37,-.261),.048)
    for i in range(5):
        box('rubber',s*.717,.81+i*.016,-.648,.146,.007,.04)
box('carbon',0,.562,-.11,.265,.266,1.13,.043)
box('carbon',0,.949,-.805,.365,.229,.055,.021)
save('cockpit')

# Segmented figure with separate hip and shoulder pivots
lathe('shirt',0,0,[(.803,.161,.123),(.94,.169,.131),(1.12,.15,.112),
                   (1.335,.222,.144),(1.423,.226,.115),(1.492,.092,.093)],20,True)
lathe('skin',0,0,[(1.438,.065,.062),(1.545,.071,.071),(1.563,.086,.101),
                  (1.667,.107,.113),(1.755,.101,.11),(1.8,.038,.041)],18,True)
lathe('hair',0,.016,[(1.636,.108,.107),(1.731,.118,.127),(1.786,.09,.098),
                     (1.812,.044,.046)],16,True)
box('hair',0,1.672,-.101,.192,.046,.045,.014)
rod('skin',(0,1.634,-.1),(0,1.631,-.136),.021)
for s in [-1,1]:
    box('glass',s*.05,1.675,-.119,.076,.039,.018,.008)
    box('skin',s*.105,1.656,0,.023,.052,.033,.01)
save('person')
rod('shirt',(0,.04,0),(0,-.215,.011),.086,12,.075)
rod('skin',(0,-.209,.011),(0,-.344,.046),.061,12,.05)
save('arm')
rod('skin',(0,0,0),(0,-.247,-.063),.056,12,.036)
rod('skin',(0,-.231,-.06),(0,-.358,-.087),.042,12,.031)
save('hand')
rod('jeans',(0,.049,0),(0,-.396,-.025),.093,14,.067)
save('thigh')
rod('jeans',(0,0,0),(0,-.365,.02),.071,12,.051)
box('shoe',0,-.406,-.032,.142,.118,.259,.044)
box('rubber',0,-.452,-.034,.145,.035,.263,.016)
save('calf')

# Three stepped wings and tapering central shaft
for j in range(3):
    angle = j*tau/3
    for i in range(7):
        dist = 29-i*4.2
        h = 65+42*i+j*12
        x,z = dist*cos(angle),dist*sin(angle)
        lathe('tower',x,z,[(0,9,9),(h,9,9)],22)
        for y in range(6,h,7):
            if y>h-52:
                lathe('aluminium',x,z,[(y,9.12,9.12),(y+.48,9.12,9.12)],22)
        for k in range(-4,5):
            a = angle+k*.278
            dx,dz = x+9*cos(a),z+9*sin(a)
            rod('aluminium',(dx,0,dz),(dx,h+1,dz),.21,5)
lathe('aluminium',0,0,[(0,7,7),(355,7,7),(369,4,4),(390,2,2),(436,.28,.28)],24)
save('burj')

# Swept palm leaves and ribbed trunk
lathe('bark',0,0,[(0,.32,.32),(.8,.225,.225),(6,.153,.153),(6.6,.291,.291)],9)
for i in range(17):
    a = i*2.4
    lift = .33+i*.178
    reach = 3.8-i*.09
    def branch(t, off=0, drop=0):
        return (t*reach*cos(a)-off*sin(a),6.41+lift*t*1.86-2.35*t*t-drop,
                t*reach*sin(a)+off*cos(a))
    for j in range(9):
        p, q = j/9,(j+1)/9
        width = .43*sin(pi*(p+.04))**.6
        for s in [-1,1]:
            solid(['leaf','fern','sage'][i%3],[branch(p),branch(q),
                  branch(q+.09,width*s,width*.61),branch(p+.105,width*s,width*.71)],[(0,1,2,3)])
save('palm')
loft('ivory', [[(-w,y,z),(w,y,z),(w*.74,-.25,z),(-w*.74,-.25,z)]
               for z,w,y in [(-8,.05,2.2),(-5,1.72,1.7),(0,2.35,1.44),(6,2.29,1.28),(7,2,1.26)]],.12)
for i in range(2):
    y = 1.85+i*1.25
    box('glass',0,y,.64,3.96-i*.72,1.34,8.7-i*3,.49)
    box('ivory',0,y+.66,.68,4.22-i*.66,.264,9-i*3,.111)
for s in [-1,1]:
    for i in range(6):
        rod('steel',(s*2,1.35,i*1.8-4),(s*2,2.04,i*1.8-4),.027)
    rod('steel',(s*2,2.04,-4),(s*2,2.04,5),.039)
rod('ivory',(0,3,1),(0,6,1),.108)
box('ivory',0,5,1,2,.15,.361,.045)
save('yacht')
Path(__file__).with_name('models.json').write_text(json.dumps(models,separators=(',',':')))
print(bpy.app.version_string, {k:sum(len(v[0])//9 for v in m.values()) for k,m in models.items()})
