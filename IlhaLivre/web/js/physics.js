// Thin layer over Jolt Physics (WebAssembly build of this repository's engine).
import initJolt from '../vendor/jolt-physics.js';
import { N, CELL, HALF, heights } from './world.js';

const STATIC = 0, MOVING = 1;
export let J;
let jolt, system, bodies, allocator, movingBP, movingObj, staticBP, staticObj, bodyFilter, shapeFilter;
let v1, v2, rv1, q1, ray, raySettings, collector;

let up, zero, water;
export const bodyList = [];		// Moving bodies with interpolated transforms

export async function init()
{
	J = await initJolt();
	const s = new J.JoltSettings();
	s.mMaxWorkerThreads = 0;
	s.mMaxBodies = 8192; s.mMaxBodyPairs = 8192; s.mMaxContactConstraints = 4096;
	const pair = new J.ObjectLayerPairFilterTable(2);
	pair.EnableCollision(STATIC, MOVING); pair.EnableCollision(MOVING, MOVING);
	const bp = new J.BroadPhaseLayerInterfaceTable(2, 2);
	bp.MapObjectToBroadPhaseLayer(STATIC, new J.BroadPhaseLayer(0));
	bp.MapObjectToBroadPhaseLayer(MOVING, new J.BroadPhaseLayer(1));
	s.mObjectLayerPairFilter = pair; s.mBroadPhaseLayerInterface = bp;
	s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pair, 2);
	jolt = new J.JoltInterface(s);
	J.destroy(s);
	system = jolt.GetPhysicsSystem(); bodies = system.GetBodyInterface(); allocator = jolt.GetTempAllocator();
	movingBP = new J.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), MOVING);
	movingObj = new J.DefaultObjectLayerFilter(jolt.GetObjectLayerPairFilter(), MOVING);
	staticBP = new J.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), STATIC);
	staticObj = new J.SpecifiedObjectLayerFilter(STATIC);
	staticBP = movingBP;
	bodyFilter = new J.BodyFilter(); shapeFilter = new J.ShapeFilter();
	v1 = new J.Vec3(); v2 = new J.Vec3(); rv1 = new J.RVec3(); q1 = new J.Quat(0, 0, 0, 1);
	ray = new J.RRayCast(); raySettings = new J.RayCastSettings(); collector = new J.CastRayClosestHitCollisionCollector();
	v1.Set(0, -12, 0); system.SetGravity(v1);
	up = new J.Vec3(0, 1, 0); zero = new J.Vec3(0, 0, 0); water = new J.Vec3(0, -12, 0);
}

const V = (x, y, z) => { v1.Set(x, y, z); return v1; };
const RV = (x, y, z) => { rv1.Set(x, y, z); return rv1; };
const Q = q => { q1.Set(q[0], q[1], q[2], q[3]); return q1; };
export const yaw = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

function addBody(shape, pos, quat, dynamic, o = {})
{
	const s = new J.BodyCreationSettings(shape, RV(...pos), Q(quat), dynamic ? J.EMotionType_Dynamic : o.kinematic ? J.EMotionType_Kinematic : J.EMotionType_Static, dynamic || o.kinematic ? MOVING : STATIC);
	s.mFriction = o.friction ?? 0.7; s.mRestitution = o.restitution ?? 0;
	if (o.mass) { s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; s.mMassPropertiesOverride.mMass = o.mass; }
	if (o.angularDamping) s.mAngularDamping = o.angularDamping;
	if (o.linearDamping) s.mLinearDamping = o.linearDamping;
	const b = bodies.CreateBody(s);
	J.destroy(s);
	bodies.AddBody(b.GetID(), dynamic || o.kinematic ? J.EActivation_Activate : J.EActivation_DontActivate);
	return b;
}

export function addTerrain()
{
	const s = new J.HeightFieldShapeSettings();
	s.mOffset = V(-HALF, 0, -HALF); s.mScale = V(CELL, 1, CELL);
	s.mSampleCount = N; s.mBlockSize = 4; s.mBitsPerSample = 8;
	s.mHeightSamples.resize(N * N);
	J.HEAPF32.set(heights, J.getPointer(s.mHeightSamples.data()) >> 2);
	const r = s.Create();
	if (r.HasError()) throw new Error(r.GetError().c_str());
	addBody(r.Get(), [0, 0, 0], [0, 0, 0, 1], false, { friction: 1 });
}

const shapeCache = new Map();
function cached(key, make) { let s = shapeCache.get(key); if (!s) { s = make(); s.AddRef(); shapeCache.set(key, s); } return s; }

export function boxShape(hx, hy, hz) { return cached(`b${hx.toFixed(2)},${hy.toFixed(2)},${hz.toFixed(2)}`, () => new J.BoxShape(V(hx, hy, hz), Math.min(0.05, hx, hy, hz))); }
export const cylinderShape = (hh, r) => cached(`c${hh.toFixed(2)},${r.toFixed(2)}`, () => new J.CylinderShape(hh, r, Math.min(0.05, hh, r)));
export const sphereShape = r => cached(`s${r}`, () => new J.SphereShape(r));

export const addStatic = (shape, pos, quat = [0, 0, 0, 1], o) => addBody(shape, pos, quat, false, o);

class Tracked
{
	constructor(body) { this.body = body; this.id = body.GetID(); this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.pp = [0, 0, 0]; this.pq = [0, 0, 0, 1]; this.read(); this.snap(); bodyList.push(this); }
	read()
	{
		const p = this.body.GetPosition(); this.p[0] = p.GetX(); this.p[1] = p.GetY(); this.p[2] = p.GetZ();
		const q = this.body.GetRotation(); this.q[0] = q.GetX(); this.q[1] = q.GetY(); this.q[2] = q.GetZ(); this.q[3] = q.GetW();
	}
	save() { for (let i = 0; i < 3; ++i) this.pp[i] = this.p[i]; for (let i = 0; i < 4; ++i) this.pq[i] = this.q[i]; }
	snap() { this.save(); }
	apply(obj, t)
	{
		const { pp, p, pq, q } = this;
		obj.position.set(pp[0] + (p[0] - pp[0]) * t, pp[1] + (p[1] - pp[1]) * t, pp[2] + (p[2] - pp[2]) * t);
		const s = pq[0] * q[0] + pq[1] * q[1] + pq[2] * q[2] + pq[3] * q[3] < 0 ? -1 : 1;
		obj.quaternion.set(pq[0] + (q[0] * s - pq[0]) * t, pq[1] + (q[1] * s - pq[1]) * t, pq[2] + (q[2] * s - pq[2]) * t, pq[3] + (q[3] * s - pq[3]) * t).normalize();
	}
	velocity() { const v = this.body.GetLinearVelocity(); return [v.GetX(), v.GetY(), v.GetZ()]; }
	teleport(pos, quat)
	{
		bodies.SetPositionAndRotation(this.id, RV(...pos), Q(quat), J.EActivation_Activate);
		v1.Set(0, 0, 0); v2.Set(0, 0, 0);
		bodies.SetLinearAndAngularVelocity(this.id, v1, v2);
		this.read(); this.snap();
	}
	moveKinematic(pos, quat, dt) { bodies.MoveKinematic(this.id, RV(...pos), Q(quat), dt); }
	force(x, y, z) { this.body.AddForce(V(x, y, z)); }
	setVelocity(x, y, z) { bodies.SetLinearVelocity(this.id, V(x, y, z)); }
	setDynamic(on) { bodies.SetMotionType(this.id, on ? J.EMotionType_Dynamic : J.EMotionType_Kinematic, J.EActivation_Activate); }
	// Lifts and slows whatever is below sea level
	float(buoyancy, dt) { bodies.ApplyBuoyancyImpulse(this.id, RV(this.p[0], 0, this.p[2]), up, buoyancy, 0.6, 0.08, zero, water, dt); }
	push(p, x, y, z) { bodies.ActivateBody(this.id); this.body.AddImpulse(V(x, y, z), RV(...p)); }
	impulse(x, y, z) { bodies.ActivateBody(this.id); this.body.AddImpulse(V(x, y, z)); }
}

export const addDynamic = (shape, pos, quat = [0, 0, 0, 1], o = {}) => new Tracked(addBody(shape, pos, quat, true, o));
export const addKinematic = (shape, pos, quat = [0, 0, 0, 1], o = {}) => new Tracked(addBody(shape, pos, quat, false, { ...o, kinematic: true }));
export function removeStatic(body) { const id = body.GetID(); bodies.RemoveBody(id); bodies.DestroyBody(id); }

export class Vehicle extends Tracked
{
	constructor(spec, pos, angle)
	{
		const { w, h, l } = spec.box;
		const [cz, cl, ch] = spec.cabin, hull = new J.StaticCompoundShapeSettings(), none = new J.Quat(0, 0, 0, 1);		// Body plus cabin, so that a rolled car rests on its roof
		hull.AddShape(new J.Vec3(0, 0, 0), none, new J.BoxShapeSettings(new J.Vec3(w / 2, h / 2, l / 2), 0.1), 0);
		hull.AddShape(new J.Vec3(0, h / 2 + ch / 2 - 0.05, cz), none, new J.BoxShapeSettings(new J.Vec3(w * 0.42, ch / 2, cl / 2), 0.1), 0);
		const offset = new J.OffsetCenterOfMassShapeSettings(V(0, spec.moto ? -0.34 : -h * 0.95 - ch * 0.12, 0), hull);
		super(addBody(offset.Create().Get(), pos, yaw(angle), true, { mass: spec.mass, friction: 0.35, angularDamping: 0.25 }));
		const s = new J.VehicleConstraintSettings();
		s.mMaxPitchRollAngle = 1.15;
		s.mWheels.clear(); const wheelSettings = [];
		const c = this.settings = spec.moto ? new J.MotorcycleControllerSettings() : new J.WheeledVehicleControllerSettings();
		c.mEngine.mMaxTorque = spec.torque; c.mEngine.mMaxRPM = spec.moto ? 9500 : 6500; c.mEngine.mMinRPM = spec.moto ? 1100 : 900;
		c.mTransmission.mClutchStrength = spec.moto ? 2 : 10;
		c.mTransmission.mSwitchTime = 0.25; c.mTransmission.mSwitchLatency = 0.25;
		s.mController = c;
		c.mDifferentials.clear(); if (spec.moto) this.bike(c);
		this.front = spec.moto ? 1 : 2;		// Number of front wheels
		for (const [i, z] of [[0, spec.axle[0]], [1, spec.axle[1]]])
		{
			for (const side of spec.moto ? [0] : [1, -1])
			{
				const k = new J.WheelSettingsWV();
				k.mPosition = V(side * spec.track / 2, spec.wheelY, z);
				k.mRadius = spec.radius; k.mWidth = spec.moto ? 0.1 : 0.28;
				k.mSuspensionMinLength = spec.moto ? 0.2 : 0.08; k.mSuspensionMaxLength = spec.travel;
				k.mSuspensionSpring.mFrequency = spec.spring; k.mSuspensionSpring.mDamping = 0.6;
				k.mMaxSteerAngle = i === 0 ? spec.moto ? 0.5 : 0.6 : 0;
				k.mMaxHandBrakeTorque = i === 0 ? 0 : spec.moto ? 600 : 5000;
				k.mMaxBrakeTorque = spec.moto ? i === 0 ? 620 : 420 : 2600;
				if (spec.moto && i === 0) { const t = Math.tan(spec.caster), d = new J.Vec3(0, -Math.cos(spec.caster), Math.sin(spec.caster)); k.mPosition = V(0, spec.wheelY, z - 0.36 * t); k.mSuspensionDirection = d; k.mSteeringAxis = V(0, Math.cos(spec.caster), -Math.sin(spec.caster)); J.destroy(d); }
				k.AddRef(); wheelSettings.push(k); s.mWheels.push_back(k);
			}
			if (spec.moto) continue;
			const d = new J.VehicleDifferentialSettings();
			d.mLeftWheel = i * 2; d.mRightWheel = i * 2 + 1; d.mEngineTorqueRatio = i === 0 ? 1 - spec.rear : spec.rear;
			c.mDifferentials.push_back(d);
			const bar = new J.VehicleAntiRollBar();
			bar.mLeftWheel = i * 2; bar.mRightWheel = i * 2 + 1; bar.mStiffness = 1500;
			s.mAntiRollBars.push_back(bar);
		}
		const constraint = this.constraint = new J.VehicleConstraint(this.body, s);
		constraint.SetVehicleCollisionTester(new J.VehicleCollisionTesterCastCylinder(MOVING, 0.05));
		system.AddConstraint(constraint);
		system.AddStepListener(new J.VehicleConstraintStepListener(constraint));
		this.controller = J.castObject(constraint.GetController(), J.WheeledVehicleController);
		this.engine = this.controller.GetEngine(); this.gearbox = this.controller.GetTransmission();
		this.wheels = wheelSettings.map((_, i) => constraint.GetWheel(i));
		this.wheelState = this.wheels.map(() => ({ steer: 0, spin: 0, y: 0, contact: false, p: [0, 0, 0], speed: 0 }));
		this.spec = spec; this.steer = 0; this.wheelSettings = wheelSettings; this.surface = wheelSettings.map(() => -1);
		J.destroy(s);
	}
	// Chain drive to the rear wheel
	bike(c)
	{
		const t = c.mTransmission, d = new J.VehicleDifferentialSettings(); t.mShiftDownRPM = 2600; t.mShiftUpRPM = 7000; t.mGearRatios.clear(); for (const r of [2.27, 1.63, 1.3, 1.09, 0.96]) t.mGearRatios.push_back(r); t.mReverseGearRatios.clear(); t.mReverseGearRatios.push_back(-4);
		c.mMaxLeanAngle = 0.85; d.mLeftWheel = -1; d.mRightWheel = 1; d.mDifferentialRatio = 4.8; c.mDifferentials.push_back(d);
	}
	forwardSpeed()
	{
		const v = this.velocity(), [x, y, z, w] = this.q;
		return v[0] * 2 * (x * z + w * y) + v[1] * 2 * (y * z - w * x) + v[2] * (1 - 2 * (x * x + y * y));
	}
	upY() { const [x, , z] = this.q; return 1 - 2 * (x * x + z * z); }
	// Grip per surface: asphalt, pavement, grass, sand. Loose ground slides earlier but more gradually.
	setSurface(i, kind)
	{
		if (this.surface[i] === kind) return; this.surface[i] = kind;
		const g = [1.25, 1.12, 0.86, 0.68][kind] * this.spec.grip, loose = kind > 1, k = this.wheelSettings[i], lon = k.mLongitudinalFriction, lat = k.mLateralFriction;
		lon.Clear(); lon.AddPoint(0, 0); lon.AddPoint(loose ? 0.14 : 0.07, 1.2 * g); lon.AddPoint(loose ? 0.6 : 0.25, g * (loose ? 1.05 : 0.92));
		lat.Clear(); lat.AddPoint(0, 0); lat.AddPoint(loose ? 7 : 4, 1.2 * g); lat.AddPoint(loose ? 30 : 22, g * (loose ? 1.02 : 0.88));
	}
	// Air drag, downforce and the resistance of soft ground
	resist(dt)
	{
		const [x, y, z] = this.velocity(), s = Math.hypot(x, y, z), soft = this.wheelState.reduce((a, w, i) => a + (w.contact ? [0, 0, 0.05, 0.16][Math.max(0, this.surface[i])] : 0), 0) / this.wheels.length, k = this.spec.drag * s + soft * this.spec.mass;
		if (s > 0.5) this.force(-x * k, -y * k - (this.grounded() ? this.spec.down * s * s : 0), -z * k);
	}
	setTuning(torque) { this.engine.mMaxTorque = this.spec.torque * torque; }
	// Riders catch a bike with their legs and their weight: it does not stay down after a knock
	balance(lean, speed)
	{
		const [x, y, z, w] = this.q, fx = 2 * (x * z + w * y), fy = 2 * (y * z - w * x), fz = 1 - 2 * (x * x + y * y), rx = 1 - 2 * (y * y + z * z), ry = lean, rz = 2 * (x * z - w * y), a = this.body.GetAngularVelocity(), ax = a.GetX(), ay = a.GetY(), az = a.GetZ();
		const room = Math.min(0.74, Math.max(0, Math.abs(speed) - 2) * 0.12), roll = lean - Math.max(-room, Math.min(room, lean)), pitch = fy - Math.max(-0.42, Math.min(0.42, fy));
		if (Math.abs(roll) > 0.01) { const t = -9000 * roll - 500 * (ax * fx + ay * fy + az * fz); this.body.AddTorque(V(fx * t, fy * t, fz * t)); }
		if (Math.abs(pitch) > 0.01) { const t = 14000 * pitch - 700 * (ax * rx + ay * ry + az * rz); this.body.AddTorque(V(rx * t, ry * t, rz * t)); }
	}
	// throttle: -1..1, steer: -1 (left) .. 1 (right)
	drive(throttle, steer, handbrake, dt)
	{
		const speed = this.forwardSpeed();
		const limit = this.spec.moto ? Math.min(1, Math.atan((13 + 8 * Math.min(1, Math.max(0, 2 - Math.abs(speed) / 11))) / Math.max(1, speed * speed)) / 0.5) : 1 / (1 + Math.max(0, Math.abs(speed) - 6) * 0.1);		// A bike may not turn harder than it can lean
		const target = steer * limit;
		this.steer += Math.max(-4 * dt, Math.min(4 * dt, target - this.steer));
		let forward = throttle, brake = 0;
		if (throttle < 0 && speed > 1.5) { forward = 0; brake = -throttle; }
		else if (throttle > 0 && speed < -1.5) { forward = 0; brake = throttle; }
		else if (throttle === 0) brake = Math.abs(speed) < 1.2 ? 0.6 : 0.04;
		if (forward > 0 && speed > this.spec.top) forward = 0;
		if (this.spec.moto) { const lean = 2 * (this.q[0] * this.q[1] + this.q[2] * this.q[3]); if (brake > 0.1) brake *= (1 - Math.abs(lean)) ** 2; const nose = 2 * (this.q[1] * this.q[2] - this.q[3] * this.q[0]), [front, rear] = this.wheelState; if (rear.contact && !front.contact && nose > 0.3) forward = 0; if (front.contact && !rear.contact && nose < -0.25) brake *= 0.2; this.balance(lean, speed); }
		if (throttle || Math.abs(steer) > 0.05 || Math.abs(speed) > 0.5) bodies.ActivateBody(this.id);
		this.controller.SetDriverInput(forward, this.steer, brake, handbrake ? 1 : 0);
	}
	park() { this.steer = 0; this.controller.SetDriverInput(0, 0, 0.3, 1); }
	readWheels(detail = false)
	{
		this.wheels.forEach((w, i) =>
		{
			const s = this.wheelState[i];
			s.steer = w.GetSteerAngle(); s.spin = w.GetRotationAngle(); s.y = this.spec.wheelY - w.GetSuspensionLength() * (this.spec.caster && i === 0 ? Math.cos(this.spec.caster) : 1); s.contact = w.HasContact();
			if (detail && s.contact) { const p = w.GetContactPosition(); s.p[0] = p.GetX(); s.p[1] = p.GetY(); s.p[2] = p.GetZ(); s.speed = w.GetAngularVelocity() * this.spec.radius; }
		});
	}
	grounded() { return this.wheelState.some(w => w.contact); }
	rpm() { return this.engine.GetCurrentRPM(); }
	// How high the engine revs, 0 idle to 1 at the limiter. The automatic gearbox changes up at about 0.82.
	rev() { const [low, up] = this.spec.moto ? [1100, 7000] : [900, 4000], x = (this.rpm() - low) / (up - low); return x < 1 ? Math.max(0, x) * 0.82 : 0.82 + 0.18 * (1 - Math.exp((1 - x) * 1.5)); }
	gear() { return this.gearbox.GetCurrentGear(); }
}

export class Character
{
	constructor(pos)
	{
		const s = new J.CharacterVirtualSettings();
		this.half = 0.55; this.radius = 0.35;
		const capsule = new J.CapsuleShape(this.half, this.radius);
		s.mShape = new J.RotatedTranslatedShapeSettings(V(0, this.half + this.radius, 0), Q([0, 0, 0, 1]), new J.CapsuleShapeSettings(this.half, this.radius)).Create().Get();
		s.mMass = 75; s.mMaxStrength = 300; s.mMaxSlopeAngle = 0.92;
		s.mSupportingVolume = new J.Plane(new J.Vec3(0, 1, 0), -this.radius);
		s.mCharacterPadding = 0.02; s.mPredictiveContactDistance = 0.1;
		s.mInnerBodyShape = s.mShape; s.mInnerBodyLayer = MOVING;
		this.c = new J.CharacterVirtual(s, RV(...pos), Q([0, 0, 0, 1]), system);
		this.c.AddRef();
		this.update_ = new J.ExtendedUpdateSettings();
		this.gravity = new J.Vec3(0, -20, 0);
		this.p = [...pos]; this.pp = [...pos]; this.v = [0, 0, 0];
		J.destroy(capsule);
	}
	save() { for (let i = 0; i < 3; ++i) this.pp[i] = this.p[i]; }
	setPosition(p) { this.c.SetPosition(RV(...p)); this.c.SetLinearVelocity(V(0, 0, 0)); this.v = [0, 0, 0]; this.p = [...p]; this.pp = [...p]; }
	onGround() { return this.c.GetGroundState() === J.EGroundState_OnGround; }
	// vx, vz: wanted velocity; jump: impulse speed or 0; waterY: surface height
	step(vx, vz, jump, dt)
	{
		const ground = this.onGround(), swim = this.p[1] < -1.15;
		let vy = this.v[1];
		if (swim) vy = Math.min(3, (-1.05 - this.p[1]) * 3) + (jump ? 2 : 0);
		else if (ground && vy <= 0.1) { this.c.UpdateGroundVelocity(); const g = this.c.GetGroundVelocity(); vy = Math.max(-3, Math.min(3, g.GetY())) + jump; }
		else vy -= 20 * dt;
		const k = ground || swim ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-3 * dt);
		this.v[0] += (vx - this.v[0]) * k; this.v[2] += (vz - this.v[2]) * k; this.v[1] = vy;
		this.c.SetLinearVelocity(V(this.v[0], vy, this.v[2]));
		this.c.ExtendedUpdate(dt, this.gravity, this.update_, movingBP, movingObj, bodyFilter, shapeFilter, allocator);
		const p = this.c.GetPosition(); this.p[0] = p.GetX(); this.p[1] = p.GetY(); this.p[2] = p.GetZ();
		if (ground && !jump) this.v[1] = 0;
		this.swimming = swim; this.ground = ground || this.onGround();
	}
}

// Fraction (0..1) along the ray where static geometry is hit
export function castRay(x, y, z, dx, dy, dz)
{
	rv1.Set(x, y, z); v2.Set(dx, dy, dz);
	ray.mOrigin = rv1; ray.mDirection = v2;
	collector.Reset();
	system.GetNarrowPhaseQuery().CastRay(ray, raySettings, collector, staticBP, staticObj, bodyFilter, shapeFilter);
	return collector.HadHit() ? collector.mHit.mFraction : 1;
}

// What a bullet meets: fraction, normal and the entry that was tagged on the body
const tags = new Map();
export const tag = (body, info) => { tags.set(body.GetID().GetIndexAndSequenceNumber(), info); return body; };
export function shoot(x, y, z, dx, dy, dz)
{
	rv1.Set(x, y, z); v2.Set(dx, dy, dz); ray.mOrigin = rv1; ray.mDirection = v2; collector.Reset(); system.GetNarrowPhaseQuery().CastRay(ray, raySettings, collector, movingBP, movingObj, bodyFilter, shapeFilter);
	if (!collector.HadHit()) return null; const h = collector.mHit, f = h.mFraction, id = h.mBodyID, body = system.GetBodyLockInterfaceNoLock().TryGetBody(id), n = body.GetWorldSpaceSurfaceNormal(h.mSubShapeID2, RV(x + dx * f, y + dy * f, z + dz * f));
	return { f, n: [n.GetX(), n.GetY(), n.GetZ()], hit: tags.get(id.GetIndexAndSequenceNumber()) };
}

export const heading = ([x, y, z, w]) => Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
export function optimize() { system.OptimizeBroadPhase(); }
export function step(dt) { for (const b of bodyList) b.save(); jolt.Step(dt, 2); for (const b of bodyList) if (b.body.IsActive()) b.read(); }
export const freeMemory = () => J.JoltInterface.prototype.sGetFreeMemory();
