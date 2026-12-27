import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEPARTMENTS } from '../shared/catalog';
import { Resource3DScene } from '../components/Resource3DScene';

export function Fleet3DPage() {
  const chartData = DEPARTMENTS.map((d) => ({
    dept: d.shortName,
    crewHave: d.fleet.crewAvailable,
    crewShort: Math.max(0, d.fleet.crewRequired - d.fleet.crewAvailable),
    vehHave: d.fleet.vehiclesAvailable,
    vehShort: Math.max(0, d.fleet.vehiclesRequired - d.fleet.vehiclesAvailable),
  }));

  return (
    <div className="space-y-10 pb-16">
      {/* Full-Width Responsive 3D Stage */}
      <section className="-mx-5 -mt-8 sm:mx-0 sm:mt-0">
        <Resource3DScene
          departments={DEPARTMENTS}
          initialDepartmentId="fire"
          heightClass="h-[calc(100dvh-64px)] min-h-[520px] rounded-none sm:rounded-2xl border-x-0 sm:border-x border-t-0 sm:border-t"
        />
      </section>

      {/* Citywide Summary Charts Below the Full 3D Stage */}
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium text-sky-400">Citywide fleet analytics</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
            Available vs Shortage across all nine departments
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Solid 3D units represent assets currently on hand. Translucent red wireframe slots show exact crew and vehicle shortages.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-white">Crew Available vs Shortage</h3>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                  <XAxis dataKey="dept" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0b1220', border: '1px solid #334155', borderRadius: '10px', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="crewHave" stackId="a" name="Available Crews" fill="#10b981" />
                  <Bar dataKey="crewShort" stackId="a" name="Shortage" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-white">Vehicles Available vs Shortage</h3>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                  <XAxis dataKey="dept" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0b1220', border: '1px solid #334155', borderRadius: '10px', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="vehHave" stackId="b" name="Available Vehicles" fill="#38bdf8" />
                  <Bar dataKey="vehShort" stackId="b" name="Shortage" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
