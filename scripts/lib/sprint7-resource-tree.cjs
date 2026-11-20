'use strict';
// Read-only companion to load-evidence: no SQL, workload launch, daemon changes or validity flags.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const sha256 = x => createHash('sha256').update(x).digest('hex');
const ROLES = ['generator', 'sut', 'db'];
const read = file => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return null; } };
const link = file => { try { return fs.readlinkSync(file); } catch { return null; } };
function parseStat(text) {
    // comm may contain spaces and closing parentheses. Never publish comm/argv/environ.
    const f = text.slice(text.lastIndexOf(')') + 2).trim().split(/\s+/);
    const result = { pid: Number(text.slice(0, text.indexOf(' '))), ppid: Number(f[1]),
        startTimeTicks: Number(f[19]), cpuUserTicks: Number(f[11]), cpuSystemTicks: Number(f[12]) };
    if (!/^\d+ \(/.test(text) || f.length < 22 || Object.values(result).some(v => !Number.isSafeInteger(v) || v < 0))
        throw new Error('PROC_STAT_INVALID');
    return result;
}
function processTable(proc = '/proc') {
    const rows = [], unreadablePids = [];
    for (const name of fs.readdirSync(proc).filter(n => /^\d+$/.test(n))) {
        try { rows.push(parseStat(fs.readFileSync(path.join(proc, name, 'stat'), 'utf8'))); }
        catch { unreadablePids.push(Number(name)); }
    }
    return { rows, unreadablePids };
}
function descendants(rows, rootPid) {
    const selected = new Set([rootPid]);
    let changed;
    do {
        changed = false;
        for (const r of rows) if (selected.has(r.ppid) && !selected.has(r.pid)) { selected.add(r.pid); changed = true; }
    } while (changed);
    return rows.filter(r => selected.has(r.pid)).sort((a, b) => a.pid - b.pid);
}
function maskCount(text) {
    if (typeof text !== 'string' || !/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(text)) return null;
    const ranges = text.split(',').map(x => x.split('-').map(Number)).map(([a, b = a]) => [a, b]).sort((a,b) => a[0]-b[0]);
    let total = 0, last = -1;
    for (const [a,b] of ranges) { if (b < a || a <= last) return null; total += b-a+1; last=b; }
    return total;
}
function mountV2(proc = '/proc') {
    const text = read(path.join(proc, 'self/mountinfo'));
    const mounts = (text || '').split('\n').filter(l => l.includes(' - cgroup2 '));
    if (mounts.length !== 1) return null;
    const fields = mounts[0].split(' - ')[0].split(' ');
    const unescape = x => x.replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n,8)));
    return { root: unescape(fields[3]), mountpoint: unescape(fields[4]) };
}
function cgroupChain(group, mount, readFile = read) {
    if (!mount || !group || !group.startsWith('/') || group.split('/').some(x => x === '..' || x === '.'))
        return { status: 'UNAVAILABLE', reason: 'CGROUP_V2_PATH_OR_MOUNT_UNAVAILABLE', ancestors: [] };
    // Namespace-relative paths with a non-root mount cannot establish unseen ancestor limits.
    if (mount.root !== '/') return { status: 'UNAVAILABLE', reason: 'CGROUP_ANCESTORS_NOT_FULLY_VISIBLE', ancestors: [] };
    let current = path.resolve(mount.mountpoint, '.' + group);
    const root = path.resolve(mount.mountpoint), ancestors = [];
    if (current !== root && !current.startsWith(root + path.sep)) throw new Error('CGROUP_PATH_ESCAPE');
    for (;;) {
        const cpuMax = readFile(path.join(current, 'cpu.max'));
        const memoryMax = readFile(path.join(current, 'memory.max'));
        const cpuset = readFile(path.join(current, 'cpuset.cpus.effective'));
        const cpuParts = /^(max|\d+) ([1-9]\d*)$/.exec(cpuMax || '');
        const quotaCpus = cpuParts && cpuParts[1] !== 'max' ? Number(cpuParts[1])/Number(cpuParts[2]) : null;
        const memoryLimitBytes = /^\d+$/.test(memoryMax || '') ? Number(memoryMax) : null;
        const kv = name => Object.fromEntries((readFile(path.join(current,name)) || '').split('\n')
            .filter(l=>/^[a-z_]+ \d+$/.test(l)).map(l=>{const [k,v]=l.split(' ');return [k,Number(v)];}));
        ancestors.push({ path: '/' + path.relative(root,current), cpuMax, quotaCpus, memoryMax, memoryLimitBytes,
            cpusetEffective: cpuset, cpusetCpus: maskCount(cpuset), memoryCurrentBytes: number(readFile(path.join(current,'memory.current'))),
            cpuStat: kv('cpu.stat'), memoryEvents: kv('memory.events') });
        if (current === root) break;
        current = path.dirname(current);
    }
    const finite = key => ancestors.map(x=>x[key]).filter(x=>Number.isFinite(x));
    const cpuLimits = [...finite('quotaCpus'), ...finite('cpusetCpus')], memoryLimits=finite('memoryLimitBytes');
    const incomplete = ancestors.some(x => (!/^(max|\d+) [1-9]\d*$/.test(x.cpuMax || '') && x.path !== '/') ||
        (!/^(max|\d+)$/.test(x.memoryMax || '') && x.path !== '/'));
    return { status: incomplete ? 'INCOMPLETE' : 'OBSERVED_VISIBLE_ANCESTORS', ancestors,
        visibleCpuUpperBound: cpuLimits.length ? Math.min(...cpuLimits) : null,
        visibleMemoryUpperBoundBytes: memoryLimits.length ? Math.min(...memoryLimits) : null,
        limitation: 'Visible hierarchy only. Cgroup namespaces may hide outer ancestors; operator must attest the host placement. A quota is a ceiling, not reserved capacity.' };
}
function number(x) { return /^\d+$/.test(x || '') ? Number(x) : null; }
function sampleTree(rootPid, table, { proc = '/proc', mount = mountV2(proc) } = {}) {
    const members = descendants(table.rows, rootPid), omissions = [];
    if (!members.some(p=>p.pid === rootPid)) return { status:'UNAVAILABLE',reason:'ROOT_PID_NOT_VISIBLE',rootPid,members:[] };
    const measured=[];
    for (const row of members) {
        const dir=path.join(proc,String(row.pid));
        try {
            const before=parseStat(fs.readFileSync(path.join(dir,'stat'),'utf8'));
            if (before.startTimeTicks!==row.startTimeTicks || before.ppid!==row.ppid) throw new Error('PID_CHANGED');
            const status=fs.readFileSync(path.join(dir,'status'),'utf8');
            const kb=(text,key)=>{const m=text?.match(new RegExp('^'+key+':\\s+(\\d+) kB','m'));return m?Number(m[1])*1024:null;};
            const smaps=read(path.join(dir,'smaps_rollup'));
            const cgroup=read(path.join(dir,'cgroup'))?.split('\n').find(l=>l.startsWith('0::/'))?.slice(3);
            const after=parseStat(fs.readFileSync(path.join(dir,'stat'),'utf8'));
            if (after.startTimeTicks!==row.startTimeTicks || after.ppid!==row.ppid) throw new Error('PID_CHANGED');
            measured.push({...before,rssBytes:kb(status,'VmRSS'),pssBytes:kb(smaps,'Pss'),cgroupPath:cgroup || null,
                pidNamespace:link(path.join(dir,'ns/pid')),cgroupNamespace:link(path.join(dir,'ns/cgroup'))});
        } catch { omissions.push('MEMBER_DISAPPEARED_OR_CHANGED:'+row.pid); }
    }
    if (table.unreadablePids.length) omissions.push('PROC_ENUMERATION_INCOMPLETE');
    if (measured.some(p=>p.rssBytes===null)) omissions.push('MEMBER_RSS_UNAVAILABLE');
    const groups=[...new Set(measured.map(p=>p.cgroupPath).filter(Boolean))];
    const cgroups=groups.map(group=>({group,...cgroupChain(group,mount)}));
    if (measured.some(p=>!p.cgroupPath) || cgroups.some(c=>c.status!=='OBSERVED_VISIBLE_ANCESTORS')) omissions.push('CGROUP_COVERAGE_INCOMPLETE');
    const rootAfter=read(path.join(proc,String(rootPid),'stat'));
    try { if (!rootAfter || parseStat(rootAfter).startTimeTicks!==members.find(p=>p.pid===rootPid).startTimeTicks) throw new Error('CHANGED'); }
    catch { omissions.push('ROOT_IDENTITY_CHANGED_DURING_SAMPLE'); }
    const complete=measured.length===members.length && omissions.length===0;
    const sum=key=>measured.reduce((n,p)=>n+(p[key] || 0),0);
    return {status:complete?'OBSERVED':'INCOMPLETE',rootPid,members:measured,cgroups,omissions,
        cpuUserTicks:sum('cpuUserTicks'),cpuSystemTicks:sum('cpuSystemTicks'),rssSumBytes:sum('rssBytes'),
        pssSumBytes:measured.length && measured.every(p=>p.pssBytes!==null)?sum('pssBytes'):null,
        limitation:'Point-in-time descendants only; exiting/reparented/short-lived processes may escape sampling. RSS sum includes shared pages multiple times, especially PostgreSQL. PSS is proportional, not exclusive memory.'};
}
function dockerIdentity(container, run = args => {
    const env={...process.env};
    for(const key of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH']) delete env[key];
    return execFileSync('docker',['--host=unix:///var/run/docker.sock',...args],{env,encoding:'utf8',timeout:4000,stdio:['ignore','pipe','pipe']});
}) {
    // Never retrieve HostConfig wholesale: it may contain sensitive logging options/bind paths.
    const format='{"id":{{json .Id}},"pid":{{json .State.Pid}},"startedAt":{{json .State.StartedAt}},"running":{{json .State.Running}},"image":{{json .Image}},"declared":{"memoryBytes":{{json .HostConfig.Memory}},"nanoCpus":{{json .HostConfig.NanoCpus}},"cpuQuota":{{json .HostConfig.CpuQuota}},"cpuPeriod":{{json .HostConfig.CpuPeriod}}}}';
    const r=JSON.parse(run(['inspect','--format',format,container]));
    if(!/^[a-f0-9]{64}$/.test(r.id)||!/^sha256:[a-f0-9]{64}$/.test(r.image)||!Number.isSafeInteger(r.pid)||r.pid<2||r.running!==true||!Number.isFinite(Date.parse(r.startedAt))) throw new Error('DOCKER_IDENTITY_INVALID');
    return r;
}
function validate(cfg) {
    if (!cfg || !/^[a-z0-9_-]{1,64}$/.test(cfg.runId || '') || !cfg.participants || Object.keys(cfg.participants).some(k=>!ROLES.includes(k))) throw new Error('RESOURCE_CONFIG_INVALID');
    for(const spec of Object.values(cfg.participants)) {
        if(!spec || !['pid','docker'].includes(spec.kind) || Object.keys(spec).some(k=>!['kind','pid','container'].includes(k))) throw new Error('ROLE_SPEC_INVALID');
        if(spec.kind==='pid'&&(!Number.isSafeInteger(spec.pid)||spec.pid<2)) throw new Error('PID_INVALID');
        if(spec.kind==='docker'&&!/^edutrack-[a-z0-9-]*(?:s7|test|qa)[a-z0-9-]*$/.test(spec.container || '')) throw new Error('TEST_CONTAINER_REQUIRED');
    }
    const durationSeconds=cfg.durationSeconds??10, intervalMs=cfg.intervalMs??1000;
    if(!Number.isInteger(durationSeconds)||durationSeconds<1||durationSeconds>600||!Number.isInteger(intervalMs)||intervalMs<1000||intervalMs>10000) throw new Error('BOUNDED_DURATION_REQUIRED');
    if(cfg.expectedEnvelope && (Object.keys(cfg.expectedEnvelope).some(k=>!['cpuCores','memoryBytes'].includes(k)) ||
        !Number.isFinite(cfg.expectedEnvelope.cpuCores)||cfg.expectedEnvelope.cpuCores<=0||!Number.isSafeInteger(cfg.expectedEnvelope.memoryBytes)||cfg.expectedEnvelope.memoryBytes<1)) throw new Error('ENVELOPE_INVALID');
    return {...cfg,durationSeconds,intervalMs};
}
function sample(cfg, deps = {}) {
    const proc=deps.proc || '/proc', table=(deps.processTable || processTable)(proc), mount=(deps.mountV2 || mountV2)(proc);
    const roles={}, omissions=[],seen=new Map();
    for(const role of ROLES) {
        const spec=cfg.participants[role];
        try {
            if(!spec) throw new Error('NOT_CONFIGURED');
            const container=spec.kind==='docker'?(deps.dockerIdentity || dockerIdentity)(spec.container):null;
            const tree=(deps.sampleTree || sampleTree)(container?.pid ?? spec.pid,table,{proc,mount});
            if(container && !tree.members.find(p=>p.pid===container.pid)?.cgroupPath?.includes(container.id)) {
                tree.status='INCOMPLETE'; (tree.omissions ||= []).push('CONTAINER_PID_NAMESPACE_LINK_UNVERIFIED');
            }
            // Resolve again after sampling, so replacement/restart cannot inherit old role metrics.
            if(container) {
                const after=(deps.dockerIdentity || dockerIdentity)(spec.container);
                if(container.id!==after.id||container.pid!==after.pid||container.startedAt!==after.startedAt) {
                    tree.status='INCOMPLETE';(tree.omissions ||= []).push('CONTAINER_CHANGED_DURING_SAMPLE');
                }
            }
            roles[role]={kind:spec.kind,...tree,...(container?{container:{id:container.id,startedAt:container.startedAt,image:container.image,declaredLimits:container.declared}}:{})};
            if(tree.status!=='OBSERVED') omissions.push(role.toUpperCase()+'_TREE_OR_CGROUP_INCOMPLETE');
            for(const p of tree.members) {
                if(seen.has(p.pid)) omissions.push('ROLE_PROCESS_OVERLAP:'+seen.get(p.pid)+':'+role);
                seen.set(p.pid,role);
            }
        } catch {roles[role]={status:'UNAVAILABLE',reason:'ROLE_ROOT_UNAVAILABLE'};omissions.push(role.toUpperCase()+'_NOT_OBSERVED');}
    }
    const rootPaths=ROLES.map(role=>roles[role]?.cgroups?.map(g=>g.group)||[]).flat();
    const allRoles=ROLES.every(role=>roles[role].status==='OBSERVED');
    let commonGroup=null;
    if(allRoles && rootPaths.length) {
        commonGroup=rootPaths[0];
        while(!rootPaths.every(p=>p===commonGroup||p.startsWith(commonGroup==='/'?'/':commonGroup+'/'))) commonGroup=path.posix.dirname(commonGroup);
    }
    const common=commonGroup?cgroupChain(commonGroup,mount,deps.readCgroupFile || read):null;
    if(!common || common.status!=='OBSERVED_VISIBLE_ANCESTORS') omissions.push('SHARED_ENVELOPE_UNVERIFIED');
    if(common && (common.visibleCpuUpperBound===null || common.visibleMemoryUpperBoundBytes===null)) omissions.push('SHARED_LIMITS_NOT_FINITE_OR_VISIBLE');
    const expected=cfg.expectedEnvelope;
    if(!expected) omissions.push('EXPECTED_ENVELOPE_NOT_DECLARED');
    if(expected && (!common || common.visibleCpuUpperBound!==expected.cpuCores || common.visibleMemoryUpperBoundBytes!==expected.memoryBytes)) omissions.push('DECLARED_EFFECTIVE_ENVELOPE_MISMATCH');
    const mem=read(path.join(proc,'meminfo'))||'', hostStat=read(path.join(proc,'stat'))||'';
    const cpuTicks=hostStat.split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
    const hostKb=key=>Number(mem.match(new RegExp('^'+key+':\\s+(\\d+)','m'))?.[1] || 0)*1024;
    const bootId=read(path.join(proc,'sys/kernel/random/boot_id'));
    const background=table.rows.filter(p=>!seen.has(p.pid));
    const backgroundRss=background.map(p=>{const text=read(path.join(proc,String(p.pid),'status'));const m=text?.match(/^VmRSS:\s+(\d+) kB/m);return m?Number(m[1])*1024:null;});
    if(!mem || !hostStat.startsWith('cpu ')) omissions.push('HOST_COUNTERS_UNAVAILABLE');
    if(!bootId) omissions.push('HOST_BOOT_IDENTITY_UNAVAILABLE');
    return {roles,commonEnvelope:common,omissions:[...new Set(omissions)].sort(),
        host:{cpuTicks,memoryTotalBytes:hostKb('MemTotal'),memoryAvailableBytes:hostKb('MemAvailable'),logicalCpus:os.cpus().length,
            bootTimeUnixSeconds:number(hostStat.match(/^btime (\d+)$/m)?.[1]),
            pidNamespace:link(path.join(proc,'self/ns/pid')),cgroupNamespace:link(path.join(proc,'self/ns/cgroup')),
            bootIdSha256:bootId?sha256(bootId):null},
        background:{visibleProcessCount:background.length,cpuUserTicks:background.reduce((n,p)=>n+p.cpuUserTicks,0),cpuSystemTicks:background.reduce((n,p)=>n+p.cpuSystemTicks,0),
            rssSumBytes:backgroundRss.reduce((n,x)=>n+(x||0),0),rssUnavailableCount:backgroundRss.filter(x=>x===null).length,
            limitation:'Other visible processes only; point-in-time counters, not historical CPU use. RSS sum double-counts shared pages; missing RSS is counted explicitly. Host may extend beyond the effective cgroup.'}};
}
async function collect(raw, deps = {}) {
    const cfg=validate(raw),now=deps.now||Date.now,sleep=deps.sleep||(ms=>new Promise(resolve=>setTimeout(resolve,ms)));
    const take=deps.sample||sample,started=now(),samples=[],omissions=new Set(),previous={};
    do {
        const at=now(),current=take(cfg,deps);
        for(const role of ROLES) {
            const r=current.roles[role];
            const root=r.members?.find(p=>p.pid===r.rootPid), identity=root?root.pid+':'+root.startTimeTicks+':'+(r.container?.id||''):null;
            if(previous[role] && identity!==previous[role]) current.omissions.push(role.toUpperCase()+'_ROOT_CHANGED_BETWEEN_SAMPLES');
            if(identity) previous[role]=identity;
        }
        current.omissions.forEach(x=>omissions.add(x));
        samples.push({at:new Date(at).toISOString(),elapsedMs:at-started,sampleDurationMs:now()-at,...current});
        if(now()-started>=cfg.durationSeconds*1000)break;
        await sleep(Math.min(cfg.intervalMs,cfg.durationSeconds*1000-(now()-started)));
    }while(samples.length<601);
    const intervals=samples.slice(1).map((s,i)=>s.elapsedMs-samples[i].elapsedMs);
    const units=key=>{try{return Number(execFileSync('getconf',[key],{encoding:'utf8',timeout:1000,stdio:['ignore','pipe','pipe']}).trim());}catch{return null;}};
    return {formatVersion:1,kind:'RESOURCE_PROCESS_TREE_COMPANION',runId:cfg.runId,startedAt:new Date(started).toISOString(),endedAt:new Date(now()).toISOString(),
        expectedEnvelope:cfg.expectedEnvelope||null,requestedIntervalMs:cfg.intervalMs,maxObservedGapMs:intervals.length?Math.max(...intervals):null,
        userHz:units('CLK_TCK'),pageSizeBytes:units('PAGESIZE'),samples,omissions:[...omissions].sort(),
        status:omissions.size?'BLOCKED_RESOURCE_EVIDENCE_INCOMPLETE':'CAPTURED_REQUIRES_PEER_REVIEW',fullLoadResult:false,
        limitations:['Never qualifies NFR-05 or authorizes a campaign. Pair with existing PG/VU/pool monitoring and before/after inventories on the SAME run/host/clock.',
            'Visible cgroup ceilings require operator review of outer namespaces, same-host topology, process ownership and complete DB postmaster/worker tree.',
            'CPU rates require per-PID deltas with unchanged startTimeTicks and USER_HZ. Do not subtract changing tree totals across samples; child exits can lose counters.',
            'RSS sums double-count shared pages. PSS sums are proportional attribution, not isolated DB RAM. No command lines, environments or credentials are collected.']};
}
module.exports={parseStat,processTable,descendants,maskCount,mountV2,cgroupChain,sampleTree,dockerIdentity,validate,sample,collect};
