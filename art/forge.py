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
    # Sculpt the fender crown independently of the bonnet and taper the undertray.
    def section(z, w, y, bottom):
        crown = .036 if abs(z) < 1.87 else .005
        pts = [(0,bottom),(.76,bottom),(.88,bottom+.045),(.953,bottom+.14),
               (.969,y-.26),(.998,y-.145),(1,y-.086),(.979,y-.036),
               (.941,y+.005),(.865,y+crown),(.78,y+crown*.83),
               (.64,y-.024),(.46,y-.043),(0,y-.055)]
        return [(u*w,v,z) for u,v in pts+ [(-u,v) for u,v in pts[-2:0:-1]]]

    loft('paint', [section(*p) for p in [
        (-2.366,.58,nose-.06,.177),(-2.322,.79,nose-.031,.167),
        (-2.212,.933,nose,.14),(-2.036,1.007,waist-.118,.15),
        (-1.85,1.028,waist-.031,.15),(-1.56,1.067,waist+.028,.156),
        (-1.38,1.067,waist+.044,.16),(-1.17,1.031,waist+.017,.15),
        (-1,.992,waist-.025,.14),(-.35,.96,waist-.065,.14),
        (.41,.977,waist-.043,.14),(.77,1.022,waist+.003,.15),
        (1.1,1.065,waist+.042,.16),(1.49,1.091,waist+.09,.17),
        (1.76,1.087,waist+.075,.183),(2.01,1.039,tail+.037,.19),
        (2.17,.99,tail+.01,.215),(2.278,.89,tail-.009,.237),
        (2.308,.735,tail-.028,.258)]], .009, True)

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
        rod('carbon',(s*.879,waist-.071,-.71),(s*1.12,waist+.02,-.66),.03,10)
        loft('paint',[[(s*(1.125+w*cos(j*tau/18)),waist+.058+h*sin(j*tau/18),z)
                       for j in range(18)]
                      for z,w,h in [(-.773,.045,.031),(-.727,.109,.063),
                                    (-.625,.134,.073),(-.553,.12,.066)]],smooth=True)
        box('mirror',s*1.12,waist+.054,-.551,.177,.088,.008,.003)
        # Mirror indicator, window channel and recessed door pull.
        rod('white',(s*1.238,waist+.045,-.644),(s*1.24,waist+.045,-.558),.004,6)
        rod('rubber',(s*.907,waist-.045,-.943),(s*.909,waist-.045,1.319),.013,8)
        rod('alloy',(s*.921,waist-.049,-.938),(s*.923,waist-.049,1.316),.004,8)
        box('carbon',s*1.009,waist-.162,.47,.027,.056,.211,.012)
        box('alloy',s*1.026,waist-.154,.472,.018,.021,.166,.008)
        for i in range(5):
            rod('brake',(s*1.022,.218,-.94+.39*i),(s*1.029,.218,-.94+.39*i),.008,6)
        for z in [-1.45,1.45]:
            rod('rubber',(s*.93,.382,z),(s*1.069,.382,z),.411,64)
            # Roll a narrow painted lip over each wheel well.
            lip = []
            for i in range(33):
                a = -.32 + i*(pi+.64)/32
                w = 1.064 + .028*sin(a)
                lip.append([(s*(w+dx),.382+r*sin(a),z+r*cos(a))
                            for dx,r in [(-.048,.411),(.013,.411),(.018,.422),(-.052,.453)]])
            loft('paint',lip,smooth=True)
        for a,b in [((.975,.227,-.965),(.981,.227,.87)),
                    ((.981,.227,.87),(1.025,waist-.098,.754)),
                    ((.975,.227,-.965),(1.005,waist-.09,-.912))]:
            rod('rubber',(a[0]*s,*a[1:]),(b[0]*s,*b[1:]),.006)
        for k in range(4):
            rod('carbon',(s*1.016,.36+k*.044,.514),(s*1.057,.42+k*.049,.893),.013)
        # Splitter intake, recessed grille and stacked daytime running lights.
        def nose_z(x):
            return -2.406+.26*max(0,x-.46)+.85*max(0,x-.79)

        loft('carbon', [[(s*x,y,nose_z(x)+dz) for y,dz in
            [(.201,.016),(.233,-.006),(nose-.066,-.004),(nose-.035,.057),
             (nose-.044,.169),(.208,.156)]]
             for x in [.45,.54,.79,.889,.943]],.013)
        for k in range(6):
            y=.25+k*.032
            for x1,x2 in [(.497,.79),(.79,.882)]:
                rod('brake',(s*x1,y,nose_z(x1)-.007),(s*x2,y+.002,nose_z(x2)-.007),.006,5)
        for k in range(3):
            y=nose-.103-k*.024
            for x1,x2 in [(.496+k*.056,.79),(.79,.901)]:
                rod('white',(s*x1,y,nose_z(x1)-.01),(s*x2,y+.007,nose_z(x2)-.01),.008)
        rod('white',(s*.91,nose-.109,nose_z(.91)-.012),
            (s*.901,.271,nose_z(.901)-.012),.009)
        rod('paint',(s*.384,.187,-2.432),(s*.48,nose-.111,-2.411),.035,9,.024)
        # Swept projector housings above the corner intake and a continuous outer blade.
        def blade(x):
            return nose_z(x) - .036
        loft('carbon',[[(s*x,nose+y,blade(x)+dz) for y,dz in
             [(-.183,.007),(-.081,-.012),(-.044,.037),(-.054,.149),(-.201,.137)]]
             for x in [.456,.53,.79,.908,.955]],.005)
        for x1,x2 in [(.476,.79),(.79,.914),(.914,.949)]:
            for dy in [-.087,-.158]:
                rod('white',(s*x1,nose+dy,blade(x1)-.015),
                            (s*x2,nose+dy,blade(x2)-.015),.008,6)
        for x in [.592,.721]:
            rod('steel',(s*x,nose-.122,blade(x)),(s*x,nose-.122,blade(x)-.021),.031,14)
            # Domed lens, annular reflector and six individual light emitters.
            loft('glass',[[(s*x+r*cos(i*tau/20),nose-.122+r*sin(i*tau/20),blade(x)-dz)
                            for i in range(20)] for r,dz in [(.027,.021),(.025,.027),(.015,.031)]],smooth=True)
            for j in range(6):
                a = j*tau/6
                px,py=s*x+.021*cos(a),nose-.122+.021*sin(a)
                rod('white',(px,py,blade(x)-.029),(px,py,blade(x)-.032),.0045,6)
            rod('white',(s*x,nose-.122,blade(x)-.03),(s*x,nose-.122,blade(x)-.033),.012,16)
        # Recessed grille surround and fine internal vanes that run
        # parallel to the deck. Avoid trim poking through the bonnet.
        for j in range(10):
            x=.512+j*.034
            rod('brake',(s*x,.248,nose_z(x)-.006),
                (s*x,nose-.186,nose_z(x)-.006),.004,5)
        loft('paint',[[(s*x,nose+y,nose_z(x)+dz) for y,dz in
                [(-.051,-.021),(-.079,-.032),(-.106,.03),(-.14,.228),(-.013,.206)]]
                for x in [.454,.61,.73,.802,.891,.934]],.013,True)
        # Recessed continuous light guide follows the compound curve of the boot.
        def blade_point(t,dy=0,dz=0):
            return (s*t,tail-.127+.021*t*t+.036*t**6+dy,
                    2.362-.026*t*t-.09*t**8+dz)
        steps = [i/24 for i in range(25)]
        loft('red',[[blade_point(t,dy,dz) for dy,dz in
             [(-.011,-.008),(-.009,.004),(.006,.005),(.012,-.001),(.009,-.012)]]
             for t in steps], smooth=True)
        loft('glass',[[blade_point(t,dy,dz) for dy,dz in
             [(-.041,-.026),(-.037,-.007),(.023,-.009),(.026,-.027)]]
             for t in steps], smooth=True)
        for i in range(10):
            pos=.716+i*.024
            rod('red',blade_point(pos,-.013),blade_point(pos+.018,-.022-i*.002),.004,6)
        # Tapered quarter panel sweeps down from the lamp into the diffuser.
        loft('paint', [[blade_point(t,dy,dz) for dy,dz in
              [(-.175,-.13),(-.188,-.048),(-.162,-.014),(-.116,-.004),
               (-.063,-.012),(-.041,-.018),(-.04,-.119)]]
              for t in steps],smooth=True)
        loft('paint', [[blade_point(t,dy,dz) for dy,dz in
              [(.031,-.066),(.037,-.018),(.066,-.004),(.082,-.02),
               (.101,-.134),(.093,-.274),(.046,-.247)]]
              for t in steps],smooth=True)
        # Wrap the painted shoulder around the end of the light guide.
        # Each station defines the wing skin and the return to the wheel arch.
        shoulder = [(.943,2.204,.0),(.99,2.228,.0),(1.015,2.19,.012),
                    (1.034,2.137,.024),(1.048,2.071,.034),(1.055,1.98,.04)]
        loft('paint', [[(s*(x+dx),tail+dy+rise,z) for dx,dy in
             [(-.082,-.45),(-.023,-.433),(-.008,-.295),(.003,-.182),
              (.004,-.101),(-.014,-.046),(-.042,-.006),(-.114,-.007),
              (-.14,-.073),(-.14,-.419)]] for x,z,rise in shoulder],.006,True)
        for a,b in zip(shoulder[1:],shoulder[2:]):
            def marker(point):
                x,z,rise = point
                return (s*(x+.006),tail-.071+rise,z)
            rod('carbon',marker(a),marker(b),.021,8)
            rod('red',tuple(v+d for v,d in zip(marker(a),(s*.018,0,0))),
                tuple(v+d for v,d in zip(marker(b),(s*.018,0,0))),.007,8)
        # Recessed exhaust throat, dark bore and a rolled metal tip.
        for offset in [0,.158]:
            x = s*(.583+offset)
            def pipe(mat,profile):
                loft(mat,[[(x+r*cos(i*tau/28),.31+r*sin(i*tau/28),z-.13*r*sin(i*tau/28))
                           for i in range(28)] for z,r in profile],smooth=True)
            pipe('steel',[(2.32,.072),(2.393,.076),(2.403,.075),(2.406,.07),
                          (2.4,.066),(2.367,.065)])
            rod('rubber',(x,.31,2.338),(x,.31,2.375),.066,28)
            pipe('brake',[(2.376,.065),(2.382,.062),(2.382,.058),(2.376,.057)])
            rod('rubber',(x,.31,2.376),(x,.31,2.384),.056,28)
        # Diffuser guide vanes follow the upturned trailing edge.
        for i in range(3):
            inner = .09 + .142*i
            loft('carbon',[[(s*(inner+dx),y,z) for y,z in
                [(.109,2.13),(.087,2.389),(.112,2.462),(.229,2.432),(.22,2.148)]]
                for dx in [-.008,.008]],.003)
            rod('alloy',(s*inner,.127,2.461),(s*inner,.212,2.44),.002,5)
        # Black mesh inside the two angled brake cooling ducts.
        for j in range(4):
            for k in range(12):
                x=.413+.038*k+.019*(j%2)
                y=.401+j*.029+.084*(x-.41)
                ring=[(s*(x+.021*cos(i*tau/6)),y+.019*sin(i*tau/6),2.35) for i in range(6)]
                for i in range(3):
                    rod('brake',ring[i],ring[i+1],.0026,3)
        rod('carbon',(s*.985,.24,.96),(s*.99,waist-.151,.77),.076,8,.121)
        rod('paint',(s*.998,.241,.986),(s*1.012,waist-.186,.665),.047)
        # Lower side intakes, metallic vanes, swept bumper edge and aero blades.
        loft('carbon',[[(s*x,y,z) for x,y in [(.344,.256),(.863,.215),(.933,.558),
                             (.816,.523),(.389,.472)]] for z in [2.199,2.335]],.018)

        loft('paint', [[(s*x, y+dy, z+dz) for dy,dz in
                       [(-.015,-.049),(0,.006),(.035,.018),(.089,.005),(.1,-.085)]]
                       for x,y,z in [(.23,.46,2.329),(.43,.475,2.342),(.71,.5,2.341),
                                     (.88,.537,2.327),(.962,.604,2.27),(.991,.661,2.156)]],smooth=True)
        rod('carbon',(s*.31,.244,2.364),(s*.973,.181,2.294),.046,8,.066)
        rod('red',(s*.904,.392,2.296),(s*.913,.482,2.307),.008)

    for side in [-1,1]:
        loft('carbon', [[(x,y,side*(z+dz)) for y,dz in [
            (.114,.014),(.138,.036),(.176,.036),(.196,.019),(.191,-.315),(.122,-.315)]]
            for x,z in [(-.982,2.115),(-.901,2.311),(-.488,2.408),
                        (0,2.418),(.488,2.408),(.901,2.311),(.982,2.115)]],.008)
    box('carbon',0,nose*.5,-2.342,.904,nose-.37,.135,.043)
    for i in range(-12,13):
        rod('brake',(i*.03,.218,-2.412),(i*.034,nose-.221,-2.412),.006,5)
    for i in range(5):
        box('brake',0,.228+i*.039,-2.417,.737,.006,.009)
    for i in range(-1,2):
        rod('steel',(.019*i-.009,nose-.138,-2.38),(.019*i+.01,nose-.096,-2.38),.006,6)
    loft('carbon', [[(x,y,z+dz) for y,dz in [
        (tail-.251,-.032),(tail-.229,.012),(tail-.065,.012),
        (tail-.038,-.021),(tail-.041,-.083),(tail-.254,-.085)]]
        for x,z in [(-1.019,2.083),(-.956,2.223),(-.868,2.281),(-.567,2.33),
                    (0,2.34),(.567,2.33),(.868,2.281),(.956,2.223),(1.019,2.083)]],.007)
    for i in range(-14,15):
        box('brake',.032*i,tail-.163,2.347,.008,.022,.006)
    box('carbon',0,.286,2.274,1.74,.206,.119,.03)
    box('carbon',0,.526,2.303,.62,.229,.054,.026)
    box('rubber',0,.53,2.361,.493,.162,.019,.009)
    for x in [-.203,.203]:
        rod('steel',(x,.563,2.37),(x,.563,2.376),.005,9)
    for j in range(3):
        rod('steel',(-.055+.044*j,tail-.201,2.382),(-.04+.044*j,tail-.18,2.382),.004,8)
    # Raised satin trim and edge seals on the number plate recess.
    for side in [-1,1]:
        rod('alloy',(.248*side,.45,2.361),(.248*side,.603,2.361),.006,6)
        rod('carbon',(.239*side,.623,2.356),(.38*side,.623,2.344),.012,6)
    box('steel',0,tail-.193,2.369,.119,.036,.011,.004)
    box('rubber',0,tail-.192,2.375,.067,.02,.01)
    box('red',0,.274,2.361,.186,.026,.015)
    for i in range(-8,9):
        box('rubber',i*.01,.274,2.37,.002,.026,.003)
    for i in [-1,1]:
        box('ivory',i*.166,.618,2.368,.064,.009,.009,.003)
    if name in ['sol','riva']:
        for i in range(8):
            z = rear+.18+i*.105
            y = top-.075-(z-rear)*(top-waist+.03)/(1.92-rear)
            for s in [-1,1]:
                box('carbon',s*.309,y,z,.576,.023,.079,.009)
            box('paint',0,y,z,.051,.033,.115,.006)
        for s in [-1,1]:
            loft('carbon',[[(s*(.566+dx),tail+y,z) for y,z in
                 [(-.029,2.013),(.009,1.977),(.143,2.072),(.148,2.14),(.043,2.13),(-.023,2.185)]]
                 for dx in [-.021,.021]],.005)
            box('carbon',s*.566,tail+.005,2.072,.095,.025,.219,.009)
            for z in [1.998,2.153]:
                rod('steel',(s*.597,tail+.016,z),(s*.597,tail+.022,z),.006,6)
        loft('carbon',[[(x,tail+y+.045*x*x,z) for z,y in
              [(1.954,.13),(1.968,.157),(2.142,.164),(2.215,.194),(2.21,.158),(2.042,.118)]]
              for x in [-1,-.78,-.49,0,.49,.78,1]],.006)
        for side in [-1,1]:
            box('carbon',side*.992,tail+.202,2.099,.017,.142,.345,.006)
            box('paint',side*1.002,tail+.223,2.09,.009,.015,.285)
            for z in [2.02,2.166]:
                rod('steel',(side*.999,tail+.19,z),(side*1.006,tail+.19,z),.006,6)
    else:
        box('red',0,top-.092,rear+.04,.64,.026,.045)
        for s in [-1,1]:
            box('steel',s*.59,top+.012,.472,.04,.05,1.64,.02)
    save(name)

    # A second panel set preserves the profile, glass and running gear at street distance.
    loft('paint',[section(*v) for v in [
        (-2.31,.72,nose,.18),(-2.1,.98,nose+.021,.155),
        (-1.45,1.06,waist+.033,.16),(-.82,.98,waist-.019,.165),
        (.65,.98,waist,.165),(1.46,1.063,waist+.084,.165),
        (2.11,1.02,tail,.21),(2.308,.825,tail-.024,.253)]],smooth=True)
    loft('glass',[arch(waist-.13,.92,-1.38,1.92),arch(top-.056,.732,-.43,rear)])
    loft('paint',[arch(top-.067,.746,-.45,rear+.03),arch(top,.66,-.355,rear-.06)])
    # Preserve the lamp surrounds, dark reveals and brightwork when the
    # full assembly switches to the single-draw traffic mesh.
    box('carbon',0,nose*.48,-2.322,.86,nose*.47,.096)
    box('carbon',0,.164,-2.27,1.68,.092,.24)
    box('carbon',0,.215,2.293,1.78,.148,.109)
    box('rubber',0,tail-.148,2.313,1.74,.21,.035)
    box('carbon',0,.503,2.316,.583,.201,.045)
    box('ivory',0,.503,2.345,.45,.12,.027)
    box('red',0,tail-.119,2.343,1.62,.038,.026)
    if name in ('sol', 'riva'):
        box('carbon',0,tail+.188,2.092,2.01,.044,.265)
        for i in range(6):
            z=rear+.21+i*.132
            y=top-.061-(z-rear)*(top-waist+.03)/(1.92-rear)
            box('carbon',0,y,z,1.18,.033,.086)
    for side in [-1,1]:
        rod('paint',(side*.91,waist,1.53),(side*.698,top-.05,rear-.21),.081,5)
        rod('paint',(side*.89,waist-.04,-1.05),(side*.72,top-.044,-.137),.044,5)
        rod('carbon',(side*.91,waist-.06,.32),(side*.735,top-.051,.32),.038,5)
        box('carbon',side*.97,.184,0,.088,.106,2.11)
        box('carbon',side*.978,waist-.17,.48,.046,.038,.205)
        box('paint',side*1.062,waist+.056,-.63,.314,.109,.163)
        box('mirror',side*1.096,waist+.056,-.543,.184,.082,.012)
        if name in ('sol', 'riva'):
            box('carbon',side*.57,tail+.074,2.08,.063,.205,.172)
        else:
            box('steel',side*.59,top+.012,.472,.041,.053,1.66)
        rod('red',(side*.802,tail-.121,2.342),(side*1.018,tail-.086,2.039),.026,6)
        rod('steel',(side*.711,.277,2.264),(side*.711,.277,2.365),.09,9)
        rod('rubber',(side*.711,.277,2.364),(side*.711,.277,2.376),.068,9)
        box('carbon',side*.65,.353,-2.261,.319,.211,.17)
        rod('rubber',(side*.402,nose-.085,-2.323),(side*.911,nose-.036,-2.196),.085,6)
        rod('white',(side*.41,nose-.062,-2.411),(side*.892,nose-.012,-2.283),.024,6)
        for z in [-1.45,1.45]:
            rod('rubber',(side*.82,.38,z),(side*1.099,.38,z),.38,20)
            rod('alloy',(side*1.099,.38,z),(side*1.108,.38,z),.277,18)
            rod('rubber',(side*1.108,.38,z),(side*1.112,.38,z),.25,18)
            for i in range(7):
                angle = tau*i/7
                rod('alloy',(side*1.121,.38,z),
                    (side*1.117,.38+.253*cos(angle),z+.253*sin(angle)),.025,4)
    save(name+'_traffic')



coach('sol',1.25,.91,.655,.864)
coach('riva',1.385,.95,.769,.93)
coach('dune',1.81,1.12,.953,1.074)
coach('taxi',1.515,.995,.784,.964)
# Rounded tyres with four circumferential channels, slotted rotors and split spokes.
profile = [(-.141,.282),(-.145,.329),(-.131,.357),(-.109,.37)]
for x in [-.077,-.03,.03,.077]:
    profile.extend([(x-.005,.37),(x-.004,.363),(x+.004,.363),(x+.005,.37)])
profile.extend([(.109,.37),(.131,.357),(.145,.329),(.141,.282)])
# Close the tyre along the inner barrel. Flat end caps cover the disc.
tyre = [(x,r*cos(a*tau/48),r*sin(a*tau/48)) for x,r in profile for a in range(48)]
quads = []
for ring in range(len(profile)):
    left = 48*ring
    right = 48*((ring+1) % len(profile))
    for a in range(48):
        b = (a+1) % 48
        quads.append((left+a,left+b,right+b,right+a))
solid('rubber',tyre,quads,smooth=True)
for s in [-1,1]:
    def rim(c, a, b, r):
        rod(c,(s*a,0,0),(s*b,0,0),r,48)
    # Embossed concentric sidewall beads around the machined rim.
    for radius in [.306,.316,.34]:
        for j in range(48):
            def bead(k):
                return (s*(.147 if radius < .34 else .141),radius*cos(k*tau/48),radius*sin(k*tau/48))
            rod('rubber',bead(j),bead(j+1),.0028,4)
    rim('steel',.119,.124,.296)
    rim('rubber',.124,.127,.28)
    rim('brake',.128,.132,.227)
    rim('carbon',.132,.135,.099)
    for j in range(16):
        a = j*tau/16
        y,z = .087*cos(a),.087*sin(a)
        rod('steel',(s*.135,y,z),(s*.139,y,z),.005,6)
    for i in range(10):
        a = tau*i/10
        rod('alloy',(s*.174,.056*cos(a),.056*sin(a)),
            (s*.186,.149*cos(a+.08),.149*sin(a+.08)),.022,6,.016)
        for offset in [-.071,.232]:
            rod('alloy',(s*.186,.145*cos(a+.08),.145*sin(a+.08)),
                (s*.159,.282*cos(a+offset),.282*sin(a+offset)),.015,6,.009)
        for j in range(4):
            angle=a+j*.142
            y,z=.206*cos(angle),.206*sin(angle)
            rod('carbon',(s*.132,y,z),(s*.134,y,z),.006,8)
    rim('carbon',.16,.184,.081)
    rim('steel',.184,.189,.038)
    rim('carbon',.189,.191,.034)
    for j in range(-1,2):
        rod('alloy',(s*.192,-.016,j*.013-.006),(s*.192,.016,j*.013+.006),.003,6)
    for i in range(5):
        a=tau*i/5
        y,z=.056*cos(a),.056*sin(a)
        rod('steel',(s*.184,y,z),(s*.191,y,z),.009,6)
save('wheel')

# The fixed caliper's outer face sits behind the inner edge of the spokes.
# The ribs, pad recess and fasteners fit one draw by sharing the enamel.
profile = [(-.096,.153),(-.081,.134),(.079,.134),(.098,.152),
           (.102,.186),(.079,.221),(.041,.235),(-.04,.235),
           (-.08,.221),(-.102,.186)]
loft('enamel', [[(x,y,z) for y,z in profile] for x in [.128,.144]], .005)
for y in [-.075,-.055,.055,.075]:
    box('enamel',.145,y,.18,.004,.009,.067,.0015)
for y in [-.081,.081]:
    rod('enamel',(.144,y,.162),(.148,y,.162),.007,6)
save('caliper')

# Driver's instrument binnacle, centre console, seats and windshield frame
box('carbon',0,.775,-.921,1.84,.275,.55,.09)
box('leather',0,.714,-.657,1.75,.165,.092,.029)
box('steel',0,.778,-.606,1.69,.014,.018)
for s in [-1,1]:
    box('leather',s*.425,.417,.056,.565,.171,.58,.079)
    box('leather',s*.425,.692,.36,.577,.685,.16,.072)
    box('carbon',s*.425,1.054,.368,.315,.23,.14,.062)
    box('carbon',s*.893,.645,0,.11,.46,1.551,.052)
    rod('carbon',(s*.855,.83,-1.12),(s*.613,1.531,-.146),.048)
    for i in range(5):
        box('rubber',s*.717,.81+i*.016,-.648,.146,.007,.04)
box('carbon',0,.562,-.11,.265,.266,1.13,.043)
box('carbon',.117,1.012,-.805,.365,.229,.055,.021)
for s in [-1,1]:
    # Turbine vents with radial aluminium vanes.
    for x in [s*.721,.117+s*.245]:
        for mat,r,z in [('steel',.061,-.604),('carbon',.056,-.601),('rubber',.047,-.598)]:
            rod(mat,(x,.851,-.687),(x,.851,z),r,28)
        for j in range(11):
            a=tau*j/11
            rod('alloy',(x+.014*cos(a),.851+.014*sin(a),-.594),
                (x+.047*cos(a+.33),.851+.047*sin(a+.33),-.597),.003,4)
    box('steel',s*.383,.748,-.603,.745,.005,.008)
    for i in range(10):
        box('carbon',s*(.017+.031*i),.666,-.602,.026,.035,.017,.002)
        box('ivory',s*(.017+.031*i),.672,-.592,.011,.004,.003)
box('carbon',-.422,.942,-.669,.486,.165,.049,.024)
box('leather',-.422,1.021,-.704,.501,.026,.163,.011)
for s in [-1,1]:
    # Stitched passenger dash and inner door pulls.
    for j in range(48):
        x=s*(.022+j*.017)
        box('alloy',x,.804,-.604,.009,.0018,.002)
    rod('steel',(s*.838,.75,-.592),(s*.783,.752,-.421),.012,12)
    rod('leather',(s*.795,.748,-.418),(s*.837,.713,-.273),.024,14)
# Knurled console switches with an index stripe and an inset rim.
for x in [-.106,0,.106]:
    rod('alloy',(x,.705,-.607),(x,.705,-.565),.028,24)
    rod('carbon',(x,.705,-.566),(x,.705,-.561),.024,24)
    for i in range(20):
        a = i*tau/20
        dx,dy=.028*cos(a),.028*sin(a)
        rod('steel',(x+dx,.705+dy,-.584),(x+dx,.705+dy,-.565),.0014,4)
    box('ivory',x,.723,-.56,.002,.011,.001)
save('cockpit')

# Shaped driving gloves, thumb gussets, knuckles, stitching and
# perforations. Local origin is at the centre of the steering column.
for s in [-1,1]:
    def grip(material, rings):
        loft(material,[[(s*(x+rx*cos(tau*j/20)),y+ry*sin(tau*j/20),z)
               for j in range(20)] for x,y,z,rx,ry in rings],smooth=True)
    grip('rubber',[(.176,.023,-.021,.047,.041),(.185,.019,.007,.052,.052),
                   (.191,.013,.043,.044,.05),(.204,-.014,.085,.036,.041)])
    grip('leather',[(.19,.011,.04,.044,.046),(.196,.001,.068,.036,.046),
                    (.209,-.016,.097,.035,.042)])
    for i in range(4):
        y=.058-.023*i
        ext=.011-abs(i-1.4)*.005
        rod('carbon',(s*(.199+ext),y,.026),(s*(.173+ext),y,-.036),.014,10,.012)
        rod('rubber',(s*(.173+ext),y,-.036),(s*.151,y,-.015),.012,10,.009)
        rod('steel',(s*(.196+ext),y,.027),(s*(.192+ext),y,.035),.002,6)
    rod('rubber',(s*.194,.006,.048),(s*.154,.02,.031),.022,14,.018)
    rod('carbon',(s*.154,.02,.031),(s*.15,.055,.016),.018,14,.013)
    grip('carbon',[(.203,-.013,.083,.04,.045),(.21,-.019,.113,.04,.046)])
    grip('alloy',[(.21,-.018,.107,.041,.047),(.211,-.019,.11,.041,.047)])
save('grips')

# Local joint origins allow the chest, pelvis and head to turn independently.
def cloth(material, sections, count=18):
    rings=[]
    for y,w,d,z in sections:
        ring=[]
        for j in range(count):
            a=tau*j/count
            crease=1+.029*sin(a*6+y*12)+.014*cos(a*8-y*17)
            ring.append((w*cos(a)*crease,y,z+d*sin(a)*crease))
        rings.append(ring)
    loft(material,rings,smooth=True)


cloth('shirt',[
    (-.064,.174,.127,0),(-.048,.176,.129,0),(.028,.166,.129,-.004),
    (.059,.175,.121,.004),(.081,.161,.113,.01),(.153,.159,.115,.006),
    (.234,.166,.116,.01),(.363,.197,.133,.002),(.453,.21,.13,-.009),
    (.517,.216,.112,0),(.554,.193,.097,.007),(.589,.089,.087,.006)],24)
lathe('shirt',0,0,[(.577,.112,.104),(.583,.108,.101),(.611,.087,.083),(.612,.074,.074)],24,True)
lathe('skin',0,.009,[(.537,.066,.066),(.63,.057,.062),(.705,.065,.071)],18,True)
for s in [-1,1]:
    rod('shirt',(s*.086,.581,.007),(s*.178,.551,.005),.018,10,.012)
    rod('shirt',(s*.062,.582,-.064),(s*.067,.512,-.109),.018,10,.007)
for y in [.445,.492,.535]:
    rod('ivory',(0,y,-.118),(0,y,-.135),.006,8)
# Shoulder seams, yoke and stitched lower hem.
for s in [-1,1]:
    rod('shirt',(0,.418,.138),(.121*s,.423,.11),.0035)
    rod('shirt',(.121*s,.423,.11),(.195*s,.477,.045),.003)
    rod('shirt',(.163*s,.059,.031),(.157*s,.216,.046),.004)
lathe('shirt',0,0,[(-.059,.177,.129),(-.054,.178,.131),(-.05,.177,.129)],32,True)
save('person')
# A crossbody sling with bound seams and brass zipper for the player.
for a,b in [((-.151,.536,.077),(-.11,.423,.13)),((-.11,.423,.13),(.126,.124,.137)),
            ((.126,.124,.137),(.169,.093,.033)),((.169,.093,.033),(.126,.138,-.088)),
            ((.126,.138,-.088),(-.094,.396,-.142)),((-.094,.396,-.142),(-.151,.535,-.074)),
            ((-.151,.535,-.074),(-.151,.569,.004)),((-.151,.569,.004),(-.151,.536,.077))]:
    rod('carbon',a,b,.018,9)
box('leather',.035,.233,.154,.238,.141,.076,.031)
box('carbon',.035,.238,.189,.204,.09,.024,.011)
box('steel',.036,.261,.203,.172,.004,.004,.001)
box('steel',.096,.25,.206,.006,.028,.004)
save('sling')

# Shaped jaw, cheeks, swept hairline, ears and fine metal sunglasses.
def portrait(layers, material):
    loft(material,[[(w*cos(tau*i/24),y,z+d*sin(tau*i/24)) for i in range(24)]
                  for y,w,d,z in layers],smooth=True)


portrait([(-.128,.034,.041,-.059),(-.116,.049,.07,-.036),
          (-.094,.071,.081,-.021),(-.063,.086,.091,-.011),
          (-.022,.091,.104,.003),(.017,.092,.106,.005),
          (.069,.087,.096,.007),(.101,.065,.072,.011),(.119,.031,.036,.011)],'skin')
portrait([(-.065,.079,.056,.046),(-.031,.091,.076,.036),
          (.023,.098,.095,.02),(.05,.102,.116,.001),(.094,.088,.107,-.006),
          (.117,.067,.079,-.013),(.131,.039,.042,-.021),(.135,.012,.017,-.022)],'hair')
for s in [-1,1]:
    lathe('skin',s*.091,.002,[(-.052,.009,.013),(-.042,.014,.018),
                             (-.01,.017,.021),(.006,.008,.013)],12,True)
    rod('hair',(s*.091,.043,-.038),(s*.09,-.028,-.028),.014,8,.005)
    # Brow arch, inset iris and a narrow upper lid.
    rod('hair',(s*.012,.009,-.102),(s*.047,.015,-.091),.004,7,.005)
    rod('hair',(s*.047,.015,-.091),(s*.067,.006,-.072),.005,7,.002)
    rod('ivory',(s*.019,-.013,-.097),(s*.051,-.013,-.084),.006,10,.005)
    rod('hair',(s*.034,-.013,-.095),(s*.035,-.013,-.099),.005,10)
    rod('hair',(s*.019,-.008,-.099),(s*.052,-.008,-.086),.0015,6)
    rod('skin',(s*.01,-.05,-.116),(s*.017,-.053,-.102),.008,9,.006)
    rod('hair',(s*.007,-.055,-.118),(s*.013,-.055,-.114),.0018,6)
    rod('skin',(0,-.077,-.105),(s*.022,-.08,-.1),.004,10,.0015)
    rod('skin',(0,-.085,-.104),(s*.022,-.08,-.1),.004,10,.0015)
    rod('hair',(0,-.081,-.106),(s*.022,-.08,-.101),.001,6)
portrait([(-.058,.008,.008,-.109),(-.049,.014,.013,-.116),
          (-.037,.012,.013,-.109),(.007,.009,.008,-.096)],'skin')
save('head')

# Taper the lenses back to follow the shape of the temples.
for s in [-1,1]:
    loft('glass',[[(s*x,y,z+dz) for y,dz in [(.003,0),(-.034,.006),(-.034,.01),(.003,.006)]]
         for x,z in [(.009,-.119),(.032,-.116),(.065,-.109),(.085,-.094)]],.002)
    rod('steel',(s*.009,.003,-.119),(s*.065,.003,-.109),.0024)
    rod('steel',(s*.065,.003,-.109),(s*.085,.003,-.094),.0024)
    rod('steel',(s*.085,-.004,-.093),(s*.101,-.007,.014),.003)
rod('steel',(-.015,-.009,-.118),(.015,-.009,-.118),.0025)
save('shades')

# Interchangeable street silhouettes share the portrait and skeleton.
lathe('shirt',0,.002,[(.04,.107,.126),(.057,.108,.127),(.119,.086,.094),
                       (.145,.037,.044),(.149,.01,.012)],20,True)
lathe('shirt',0,-.117,[(.036,.104,.084),(.044,.104,.084)],20,True)
rod('ivory',(0,.091,-.114),(0,.072,-.119),.008,6)
save('cap')

portrait([(-.204,.068,.043,.081),(-.137,.092,.05,.078),
          (-.071,.105,.06,.062),(.02,.106,.087,.041),(.09,.089,.082,.018),
          (.123,.047,.046,0)],'hair')
lathe('hair',0,.095,[(.051,.032,.023),(.086,.068,.065),(.127,.064,.06),
                     (.151,.051,.044),(.16,.028,.023)],14,True)
save('bun')

box('jeans',0,.294,.174,.294,.394,.141,.051)
box('shirt',0,.242,.236,.246,.198,.07,.029)
box('rubber',0,.315,.273,.217,.011,.008)
box('ivory',.074,.302,.277,.009,.034,.007)
for s in [-1,1]:
    x=.134*s
    rod('jeans',(x,.429,.159),(x,.567,.058),.021,9)
    rod('jeans',(x,.567,.058),(x,.562,-.067),.02,9)
    rod('jeans',(x,.562,-.067),(x,.407,-.128),.021,10)
    rod('jeans',(x,.407,-.128),(x,.273,-.103),.02,10)
    rod('jeans',(x,.273,-.103),(x*1.31,.153,.013),.014,8)
    rod('jeans',(x*1.31,.153,.013),(x,.131,.134),.014,8)
save('rucksack')
cloth('shirt',[(.065,.021,.034,0),(.045,.06,.059,.003),(.012,.079,.079,.004),
               (-.055,.083,.082,0),(-.131,.073,.072,0),(-.194,.069,.069,.016),
               (-.199,.072,.072,.016),(-.21,.071,.071,.017)])
lathe('skin',0,.021,[(-.366,.031,.035),(-.34,.049,.048),(-.292,.053,.053),
                      (-.247,.059,.059),(-.186,.063,.064)],14,True)
save('arm')
portrait([(-.25,.031,.029,-.034),(-.208,.032,.033,-.029),
          (-.125,.04,.045,-.02),(-.074,.054,.054,-.011),(-.026,.052,.051,-.004),
          (.022,.043,.042,.002)],'skin')
portrait([(-.331,.021,.032,-.047),(-.303,.027,.039,-.042),(-.268,.026,.041,-.036),
          (-.23,.029,.032,-.034)],'skin')
for i in range(4):
    z=-.068+i*.018
    rod('skin',(0,-.301,z),(.003,-.369+abs(i-1.4)*.011,z-.009),.01,8,.007)
rod('skin',(0,-.269,-.062),(.002,-.326,-.099),.014,9,.011)
save('hand')
cloth('jeans',[(.091,.078,.091,0),(.054,.096,.108,.008),(-.012,.1,.113,.009),
              (-.093,.089,.104,0),(-.21,.08,.09,-.012),(-.313,.07,.079,-.021),
              (-.362,.069,.074,-.025),(-.408,.065,.064,-.022)])
# Folded pocket hem and double-stitched trouser seam.
for side in [-1,1]:
    rod('jeans',(side*.098,-.019,.003),(side*.08,-.207,-.008),.003,6)
    rod('jeans',(side*.08,-.207,-.008),(side*.069,-.365,-.021),.003,6)
    rod('jeans',(0,-.102,.113),(side*.051,-.087,.091),.003,6)
save('thigh')
cloth('jeans',[(.04,.065,.068,0),(-.016,.066,.066,0),(-.051,.065,.064,.01),
              (-.12,.064,.072,.027),(-.222,.054,.06,.027),(-.302,.047,.052,.018),
              (-.321,.052,.058,.018),(-.353,.051,.056,.018)])
portrait([(-.458,.067,.133,-.037),(-.432,.069,.135,-.037),(-.407,.067,.131,-.036),
          (-.387,.066,.098,-.011),(-.343,.059,.066,.017)],'shoe')
portrait([(-.466,.064,.13,-.038),(-.454,.07,.136,-.038),(-.446,.07,.136,-.038)],'rubber')
for i in range(4):
    rod('shoe',(-.031,-.382-i*.006,-.047-i*.015),(.031,-.382-i*.006,-.047-i*.015),.004,6)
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
trunk=[(0,.32,.32)]
for i in range(31):
    y=.22+i*.193
    r=.178+.073*(1-i/31)**3+.03*sin(i*2.1)
    trunk.extend([(y,r,r),(y+.14,r+.031,r+.031)])
trunk.extend([(6.18,.331,.331),(6.49,.293,.293)])
lathe('bark',0,0,trunk,12)
# The lower canopy retains pruned frond bases in overlapping spirals.
for k in range(52):
    angle=k*2.4
    y=4.1+.042*k
    width=.205+.118*(k/52)**2
    def scale(a,h,r):
        return (r*cos(a+angle),y+h,r*sin(a+angle))
    solid('bark',[scale(-.52,0,width),scale(.52,0,width),
                  scale(.37,.18,width+.051),scale(-.37,.18,width+.051),
                  scale(0,.24,width+.057),scale(0,.15,width+.092)],
          [(0,1,5),(1,2,5),(2,4,5),(4,3,5),(3,0,5)])
frond_rng=random.Random(381)
canopy=[]
for i in range(41):
    a=i*2.4+frond_rng.uniform(-.18,.18)
    lift=-.21+i*.089+frond_rng.uniform(-.29,.3)
    reach=4.42-i*.064+frond_rng.uniform(-.41,.26)
    canopy.append((a,lift,reach))
    def branch(t, off=0, drop=0):
        return (t*reach*cos(a)-off*sin(a),6.41+lift*t*1.86-2.35*t*t-drop,
                t*reach*sin(a)+off*cos(a))
    for j in range(7):
        rod('fern',branch(j/7),branch((j+1)/7),.021-j*.002,4)
    vertices,faces=[],[]
    for j in range(44):
        p=(j+1)/47
        for side in [-1,1]:
            start=len(vertices)
            q=p+frond_rng.uniform(.016,.024)
            width=frond_rng.uniform(.44,.75)*sin(pi*p)**.54
            tip=q+frond_rng.uniform(.056,.14)
            drop=width*frond_rng.uniform(.5,1.3)
            vertices.extend([branch(p),branch(q),branch(tip,width*side,drop),
                             branch(tip-.024,width*side*.74,drop*.47)])
            faces.append(tuple(range(start,start+4)))
    solid(['leaf','fern','sage'][i%3],vertices,faces)
# Dried leaves hang vertically under the green fronds.
for k in range(16):
    a=k*2.4
    def droop(t,side):
        r=.23+(1.06+.42*sin(k*3.3))*t
        y=6.37+.93*t-(2.31+.53*cos(k*6.7))*t*t
        w=side*.17*sin(t*pi)**.4
        return (r*cos(a)-w*sin(a),y,r*sin(a)+w*cos(a))
    for j in range(7):
        solid('bark',[droop(t,side) for t,side in
              [(j/7,-1),(j/7,1),((j+1)/7,1),((j+1)/7,-1)]],[(0,1,2,3)])
save('palm')

# Preserve the same crown silhouette at distance with folded frond ribbons.
lathe('bark',0,0,[trunk[0],trunk[35],trunk[-1]],6)
for i,(a,lift,reach) in enumerate(canopy):
    strip,faces=[],[]
    for j in range(6):
        t=j/5
        width=.29*sin(pi*t)**.64+.012
        mid=t*reach
        y=6.41+lift*t*1.86-2.35*t*t
        for side in [-1,0,1]:
            strip.append((mid*cos(a)-width*side*sin(a),y-abs(side)*width*.64,
                          mid*sin(a)+width*side*cos(a)))
        if j:
            k=(j-1)*3
            faces.extend([(k,k+1,k+4,k+3),(k+1,k+2,k+5,k+4)])
    solid(['leaf','fern','sage'][i%3],strip,faces)
save('palm_far')

# Three-deck sports cruiser, narrowing waterline, walk-around teak deck.
hull=[(-9,.05,2.33),(-8,.96,2.18),(-6,1.89,1.91),(-3,2.36,1.67),
      (0,2.52,1.47),(4,2.46,1.38),(6,2.23,1.24),(7.3,2.13,1.21)]
loft('ivory', [[(x*w,v,z) for x,v in [(-1,y),(-1,y-.22),(-.901,.53),(-.684,-.25),
                                      (0,-.49),(.684,-.25),(.901,.53),(1,y-.22),(1,y)]]
               for z,w,y in hull], .072, True)
for side in [-1,1]:
    for i, (z,w,y) in enumerate(hull):
        if i==0: continue
        prev,width,high=hull[i-1]
        for dy in [.12,.71]:
            rod('steel',(side*width,high+dy,prev),(side*w,y+dy,z),.033,7)
        for f in [.5,1]:
            x=side*(width*(1-f)+w*f)
            v=high*(1-f)+y*f
            j=prev*(1-f)+z*f
            rod('steel',(x,v,j),(x,v+.71,j),.023,6)
    for j in range(-3,5):
        x=side*(2.423-.008*j*j)
        rod('glass',(x-side*.25,1.04,j),(x,1.04,j),.167,16)
    for j in range(5):
        rod('ivory',(side*1.99,1.51,j*1.56-3.1),(side*1.66,2.67,j*1.54-2.6),.065)
    rod('ivory',(side*1.73,2.62,3.3),(side*1.26,4.16,1.78),.18,8,.086)
    box('leather',side*1.67,1.51,5.4,.67,.38,2.32,.096)
for i in range(2):
    h=1.42+i*1.43
    w=2.04-.41*i
    bow=-4.8+i*2.59
    stern=4.63-i*1.52
    loft('glass', [[(x*width,y,z) for x,z in [(-.7,front),(.7,front),(1,front+.94),
                   (1,stern-.5),(.86,stern),(-.86,stern),(-1,stern-.5),(-1,front+.94)]]
                   for y,width,front in [(h,w,bow),(h+1.19,w-.32,bow+1.92)]],.096,True)
    box('ivory',0,h+1.27,(bow+stern)*.5+.98,w*2+.21,.256,stern-bow,.123)
    box('white',0,h+1.16,stern+.15,2.4,.025,.132)
for k in range(4):
    box('ivory',0,1.08-k*.195,7.2+k*.289,3.69,.202,.473,.042)
    box('leather',0,1.193-k*.195,7.2+k*.289,3.58,.019,.32)
rod('ivory',(0,4,1),(0,6,1.63),.153,12,.087)
box('ivory',0,5.6,1.52,2,.15,.361,.045)
for side in [-1,1]:
    lathe('ivory',side*.91,1.35,[(4.21,.28,.28),(4.67,.33,.33),(4.88,.21,.21),(4.92,.1,.1)],18,True)
    rod('steel',(side*.7,4.21,2),(side*.79,6.38,2.45),.025)
save('yacht')

# Rounded panoramic capsules, window surrounds and light rails.
def capsule(z,width,height):
    return [(width*cos(a*tau/32),height*sin(a*tau/32),z) for a in range(32)]
loft('glass',[capsule(z,1.75*q,1.46*q) for z,q in
             [(-3.41,.69),(-3.19,.92),(-2.75,1),(2.75,1),(3.19,.92),(3.41,.69)]],smooth=True)
for z in [-3.1,-2.24,-.89,.89,2.24,3.1]:
    q= .98 if abs(z)>3 else 1.03
    loft('ivory',[capsule(z+dz,1.75*q,1.46*q) for dz in [-.052,.052]],smooth=True)
for side in [-1,1]:
    box('white',side*1.52,.744,0,.082,.073,5.85,.029)
    box('aluminium',side*1.41,-.879,0,.132,.139,5.85,.044)
box('ivory',0,1.32,0,2.53,.33,6.72,.143)
box('ivory',0,-1.32,0,2.31,.38,6.54,.143)
save('capsule')


# Trained bougainvillea. Keep the outline at distance with a core of
# overlapping crowns. Close up, individual folded leaves and bracts
# follow the outer ends of radial shoots.
def hedge(detail):
    rng = random.Random(206)
    sprays = {}
    for row in range(5):
        z = (row - 2) * .626
        x = .31 * sin(row * 2)
        height = .46 + .08 * cos(row * 3)
        for side in [-1, 1]:
            lathe('leaf', x + side * .314, z, [
                (0, .33, .34), (height*.45, .536, .549),
                (height*.91, .435, .418), (height*1.16, .16, .15)
            ], 7, True)
        if not detail:
            continue
        for i in range(98):
            azimuth = i * 2.4
            radial = rng.random() ** .5
            tip = Vector((x + .82 * radial * cos(azimuth),
                          height * (1.18 - .68 * radial ** 3),
                          z + .54 * radial * sin(azimuth)))
            for j in range(5):
                blossom = i % 8 == 0 and j < 3
                material = 'bract' if blossom else rng.choice(['leaf', 'sage', 'fern'])
                vertices, faces = sprays.setdefault(material, ([], []))
                angle = azimuth + j * 2.1
                size = rng.uniform(.071, .119) * (.6 if blossom else 1)
                base = tip + Vector((0, .086 - .021*j, 0))
                axis = Vector((cos(angle), rng.uniform(-.42, 1.14), sin(angle))) * size
                width = Vector((-sin(angle), .21, cos(angle))) * (size * .37)
                mid = base + axis * .45
                n = len(vertices)
                vertices.extend([base, mid+width, mid-width, base+axis,
                                 mid - Vector((0, size*.134, 0))])
                faces.extend([(n,n+1,n+4),(n+1,n+3,n+4),(n+3,n+2,n+4),(n+2,n,n+4)])
    for material, (vertices, faces) in sprays.items():
        solid(material, vertices, faces)


hedge(True)
save('hedge')
hedge(False)
save('hedge_far')
Path(__file__).with_name('models.json').write_text(json.dumps(models,separators=(',',':')))
print(bpy.app.version_string, {k:sum(len(v[0])//9 for v in m.values()) for k,m in models.items()})
