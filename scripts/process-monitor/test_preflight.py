import copy
import hashlib
import io
import json
import os
from pathlib import Path
import tarfile
import stat
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch
import build_helper
import preflight as pf


def config():
    return {"version":1,"applicationSha":pf.APP,"collectorImage":"sha256:"+"a"*64,
            "uid":1000,"gid":1000,"socketGid":123,
            "roles":{r:{"container":"edutrack-s7-"+r,"image":"sha256:"+str(i)*64,
                        "probePath":"/tmp/tu-proc-probe-unit" if r=="db" else "/tu-proc-probe"}
                     for i,r in enumerate(("db","generator","sut"),1)}}


def actual(c,output,mode):
    readonly=["/proc","/sys/fs/cgroup"]+(["/var/run/docker.sock"] if mode=="collect" else [])
    return {"image":c["collectorImage"],"privileged":False,"pidMode":"host","cgroupnsMode":"host",
            "readOnlyRootfs":True,"capAdd":[],"capDrop":["ALL"],"securityOpt":["no-new-privileges"],
            "user":"1000:1000","networkMode":"none","groupAdd":["123"] if mode=="collect" else [],
            "tmpfs":{"/tmp":"rw,noexec,nosuid,nodev,size=16m,mode=1777"},
            "mounts":[{"Type":"bind","Source":p,"Destination":p,"RW":False,"Propagation":"rprivate"} for p in readonly]+
                     [{"Type":"bind","Source":str(output),"Destination":"/evidence","RW":True}]}


class LauncherControls(unittest.TestCase):
    def test_missing_diagnostic_tmpfs_still_fails_closed(self):
        c=config();record=actual(c,Path('/private-evidence'),'witness');record['tmpfs']=None
        with self.assertRaisesRegex(ValueError,'FIXED_TMPFS_REQUIRED'):
            pf.check_launch(record,c,Path('/private-evidence'),'witness')

    def test_present_diagnostic_tmpfs_keeps_security_validation(self):
        c=config();record=actual(c,Path('/private-evidence'),'witness')
        pf.check_launch(record,c,Path('/private-evidence'),'witness')
        record['mounts'][0]['RW']=True
        with self.assertRaisesRegex(ValueError,'ACTUAL_READONLY_METADATA_MOUNT_REQUIRED'):
            pf.check_launch(record,c,Path('/private-evidence'),'witness')

    def collect_fixture(self, change=None):
        c=config();c.update(binarySha256="d"*64,engineId="engine-one",sutSourceRoot="/source",
                            applicationFiles={"backend/index.js":"f"*64},toolingSourceHashes={n:"d"*64 for n in pf.PAYLOAD})
        ctx={"bootId":"boot-one","pidNamespace":"pid:[one]","cgroupNamespace":"cgroup:[one]",
             "mountDeviceInode":[1,2],"uid":1000,"gid":1000,"groups":[1000,123],
             "credentials":{"NoNewPrivs":"1","CapEff":"0000000000000000","Seccomp":"2"}}
        witness=json.dumps({"context":ctx}).encode()
        binding=b'{"runId":"unit-only-not-runtime"}'
        binding_sha=hashlib.sha256(binding).hexdigest()
        c["witnessSha256"]=hashlib.sha256(witness).hexdigest()
        host={"bootId":"boot-one","pidNamespace":"pid:[one]","processes":[],"censusErrors":[]}
        roles={};identities={}
        for i,r in enumerate(("db","generator","sut"),10):
            c["roles"][r].update(id=str(i-9)*64,pid=i,startedAt="fixed")
            # ids must be full hex and embedded in each observed cgroup leaf.
            ident=c["roles"][r]["id"]
            name={"db":"postgres","generator":"k6","sut":"node"}[r]
            proc={"pid":i,"ppid":0,"name":name,"startTicks":100+i,"namespacePids":[i,1],
                  "cgroupMembership":"0::/docker/"+ident,"rssBytes":100,"pssBytes":50,"userTicks":1,"systemTicks":1}
            host["processes"].append(proc)
            roles[r]={"rootPid":1,"rootInstanceStable":True,"bootId":"boot-one","pidNamespace":"pid:[role]",
                      "processes":[dict(proc,pid=1,namespacePids=[1])],"censusErrors":[],"summary":{"pssComplete":True}}
            identities[c["roles"][r]["container"]]=dict(c["roles"][r],running=True)
        current=copy.deepcopy(ctx)
        if change=="witness":current["cgroupNamespace"]="cgroup:[other]"
        if change=="pss":roles["db"]["summary"]["pssComplete"]=False
        recorded=[];calls=[]
        def cli(*args,**kwargs):
            calls.append(args)
            if args[0]=="info":return json.dumps({"id":"engine-one","version":"2","driver":"cgroupfs"})
            role=next(r for r in roles if c["roles"][r]["container"] in args)
            if "sha256sum" in args:
                if args[-1].endswith("backend/index.js"):return "f"*64+"  /source/backend/index.js"
                return ("e" if change=="helper" else "d")*64+"  helper"
            return json.dumps(roles[role])
        inspected={}
        def read_identity(name):
            inspected[name]=inspected.get(name,0)+1
            result=copy.deepcopy(identities[name])
            if change=="restart" and inspected[name]>1:result["startedAt"]="changed"
            return result
        original=Path.stat
        with patch.object(pf,"context",return_value=current),patch.object(pf.monitor,"read_private",side_effect=lambda p:binding if p.endswith("binding.json") else witness if p.endswith("witness.json") else json.dumps(c).encode()),patch.object(pf,"sha",return_value="d"*64),patch.object(Path,"stat",autospec=True,side_effect=lambda p,*a,**kw:SimpleNamespace(st_mode=stat.S_IFSOCK|0o660,st_uid=0,st_gid=123) if str(p)=="/var/run/docker.sock" else original(p,*a,**kw)),patch.object(pf,"docker",side_effect=cli),patch.object(pf,"inspect",side_effect=read_identity),patch.object(pf,"run",return_value=json.dumps(host)),patch.object(pf.cg,"prove",return_value={"omissions":[]}),patch.object(pf,"save",side_effect=lambda path,value:recorded.append(copy.deepcopy(value))):
            code=pf.image_mode("collect",binding_sha)
        return code,recorded[-1],calls

    def test_collects_three_real_role_interfaces_without_qualification_claim(self):
        code,report,_=self.collect_fixture()
        self.assertEqual(code,0)
        self.assertEqual(report["status"],"PREFLIGHT_PEER_REVIEW_REQUIRED")
        self.assertEqual(set(report["roles"]),{"db","generator","sut"})
        self.assertFalse(report["socket"]["apiReadOnly"])
        self.assertEqual(report["qualification"],"NOT_RUN")
        self.assertFalse(report["fullCampaignAllowed"])

    def test_independent_witness_mismatch_stops_before_role_exec(self):
        code,report,calls=self.collect_fixture("witness")
        self.assertEqual(code,1);self.assertEqual(calls,[])
        self.assertEqual(report["errorCode"],"ENGINE_HOST_WITNESS_MISMATCH")

    def test_unobservable_pss_stays_omission_not_zero_or_success(self):
        code,report,_=self.collect_fixture("pss")
        self.assertEqual(code,2)
        self.assertEqual(report["status"],"PREFLIGHT_WITH_OMISSIONS")
        self.assertIn("db:PSS_INCOMPLETE",report["omissions"])

    def test_wrong_role_helper_hash_fails_and_keeps_partial_context(self):
        code,report,_=self.collect_fixture("helper")
        self.assertEqual(code,1);self.assertIn("context",report)
        self.assertEqual(report["errorCode"],"ROLE_HELPER_MISMATCH")

    def test_role_restart_during_preflight_fails_and_keeps_role_evidence(self):
        code,report,_=self.collect_fixture("restart")
        self.assertEqual(code,1);self.assertIn("roles",report)
        self.assertEqual(report["errorCode"],"ROLE_CHANGED_DURING_PREFLIGHT")

    def test_wrong_evidence_bind_stops_before_namespace_inspection(self):
        captured=[]
        with patch.object(pf.monitor,"read_private",return_value=b"wrong-mount"),patch.object(pf,"context") as ctx,patch.object(pf,"save",side_effect=lambda p,v:captured.append(v)):
            self.assertEqual(pf.image_mode("witness","a"*64),1)
        ctx.assert_not_called()
        self.assertEqual(captured[0]["errorCode"],"ACTUAL_EVIDENCE_BINDING_MISMATCH")

    def test_plan_never_calls_docker_or_creates_output(self):
        with tempfile.TemporaryDirectory() as d:
            app=Path(d)/"application";app.mkdir()
            c=config();c.update(applicationRoot=str(app),collectorBuildReceipt="not-read-in-plan",sutSourceRoot="/source")
            out=Path(d)/"new-output"
            with patch.object(pf.monitor,"read_private",return_value=json.dumps(c).encode()),patch.object(pf,"source_manifest",return_value={"backend/index.js":"f"*64}),patch.object(pf.os,"getuid",return_value=1000),patch.object(pf.os,"getgid",return_value=1000),patch.object(pf,"docker") as cli:
                result=pf.host_mode("plan","unused",str(out))
            cli.assert_not_called();self.assertFalse(out.exists())
            self.assertEqual(result["status"],"PLAN_ONLY_NOT_EXECUTED")

    def test_exact_metadata_launcher_no_privileged_network_or_load(self):
        c=config();pf.validate_config(c)
        args=pf.launch_args(c,Path("/private/new"),"edutrack-s7-test","collect")
        self.assertIn("--cap-drop=ALL",args)
        self.assertIn("--pid=host",args)
        self.assertIn("--cgroupns=host",args)
        self.assertNotIn("--privileged",args)
        self.assertNotIn("--cap-add",args)
        self.assertEqual(args[-2:],[c["collectorImage"],"collect"])
        self.assertIn("--network",args);self.assertIn("none",args)
        self.assertNotIn("--env-file",args)

    def test_recursive_readonly_mounts_are_explicitly_private(self):
        args=pf.launch_args(config(),Path("/private/new"),"edutrack-s7-test","collect")
        for source in ("/proc","/sys/fs/cgroup"):
            self.assertIn("type=bind,source="+source+",target="+source+",readonly,bind-recursive=readonly,bind-propagation=rprivate",args)

    def test_shared_metadata_propagation_is_rejected(self):
        c=config();output=Path("/private-evidence")
        for propagation in (None,"shared","rshared","slave"):
            value=actual(c,output,"collect");value["mounts"][0]["Propagation"]=propagation
            with self.subTest(propagation=propagation),self.assertRaisesRegex(ValueError,"PRIVATE_PROPAGATION"):
                pf.check_launch(value,c,output,"collect")

    def test_installed_collector_accepts_external_private_evidence_but_not_package_files(self):
        import runpy, shlex
        dockerfile=Path(__file__).with_name("collector.Dockerfile").read_text()
        line=next(line for line in dockerfile.splitlines() if line.startswith("COPY monitor.py "))
        target=shlex.split(line)[-1]
        with tempfile.TemporaryDirectory() as directory:
            image=Path(directory)
            package=image/target.lstrip("/");package.mkdir(parents=True)
            installed=package/"monitor.py"
            installed.write_bytes(Path(__file__).with_name("monitor.py").read_bytes())
            evidence=image/"evidence";evidence.mkdir(mode=0o700)
            external=evidence/"binding.json";external.write_bytes(b"binding");external.chmod(0o600)
            namespace=runpy.run_path(str(installed),run_name="packaged_guard_control")
            self.assertEqual(namespace["read_private"](str(external)),b"binding")
            inside=package/"private";inside.mkdir(mode=0o700)
            internal=inside/"binding.json";internal.write_bytes(b"binding");internal.chmod(0o600)
            with self.assertRaisesRegex(ValueError,"PRIVATE_OUTSIDE_REPOSITORY"):
                namespace["read_private"](str(internal))

    def test_desktop_proxy_requires_explicit_socket_source_and_stays_readonly(self):
        c=config();out=Path("/private-evidence");value=actual(c,out,"collect")
        mount=next(m for m in value["mounts"] if m["Destination"]=="/var/run/docker.sock")
        mount["Source"]="/run/host-services/docker.proxy.sock"
        with self.assertRaisesRegex(ValueError,"READONLY_METADATA_MOUNT"):
            pf.check_launch(value,c,out,"collect")
        c["approvedDockerSocketSource"]="/run/host-services/docker.proxy.sock"
        pf.validate_config(c);pf.check_launch(value,c,out,"collect")
        mount["RW"]=True
        with self.assertRaisesRegex(ValueError,"READONLY_METADATA_MOUNT"):
            pf.check_launch(value,c,out,"collect")
        c["approvedDockerSocketSource"]="/arbitrary/socket"
        with self.assertRaisesRegex(ValueError,"FIXED_OWNER_SOCKET_SOURCE"):
            pf.validate_config(c)

    def test_desktop_alias_refuses_linux_host_or_another_engine(self):
        c=config();c["approvedDockerSocketSource"]="/run/host-services/docker.proxy.sock"
        pf.validate_socket_context(c,{"operatingSystem":"Docker Desktop"},"darwin")
        for os_name,host in [("Ubuntu","darwin"),("Docker Desktop","linux"),("",None)]:
            with self.subTest(os_name=os_name,host=host),self.assertRaises(ValueError):
                pf.validate_socket_context(c,{"operatingSystem":os_name},host)

    def test_independent_witness_has_no_socket_or_socket_group(self):
        args=pf.launch_args(config(),Path("/private/new"),"edutrack-s7-witness","witness")
        self.assertFalse(any("docker.sock" in arg for arg in args))
        self.assertNotIn("--group-add",args)

    def test_actual_security_and_readonly_mounts_checked_from_engine(self):
        c=config();output=Path("/private/new")
        for mode in ("witness","collect"):
            good=actual(c,output,mode);pf.check_launch(good,c,output,mode)
            for key,value in (("privileged",True),("pidMode","private"),("cgroupnsMode","private"),
                              ("capAdd",["SYS_PTRACE"]),("networkMode","host"),("user","0:0"),
                              ("readOnlyRootfs",False),("groupAdd",["999"]),("tmpfs",{})):
                changed=copy.deepcopy(good);changed[key]=value
                with self.subTest(mode=mode,key=key),self.assertRaises(ValueError):pf.check_launch(changed,c,output,mode)
            changed=copy.deepcopy(good);changed["mounts"][0]["RW"]=True
            with self.assertRaisesRegex(ValueError,"READONLY"):pf.check_launch(changed,c,output,mode)

    def test_extra_mount_never_accepted_as_same_launcher(self):
        c=config();output=Path("/private/new");a=actual(c,output,"collect")
        a["mounts"].append({"Type":"bind","Source":"/","Destination":"/host","RW":True})
        with self.assertRaisesRegex(ValueError,"UNEXPECTED_MOUNT"):pf.check_launch(a,c,output,"collect")

    def test_no_mutable_image_invalid_role_or_unpinned_application(self):
        for mutate in (lambda c:c.update(collectorImage="python:latest"),lambda c:c.update(applicationSha="main"),
                       lambda c:c.update(uid=0),lambda c:c.update(version=True),
                       lambda c:c["roles"]["db"].update(container="production-db"),
                       lambda c:c["roles"]["sut"].update(probePath="/bin/sh"),
                       lambda c:c.update(DATABASE_URL="synthetic-not-a-real-secret")):
            c=config();mutate(c)
            with self.assertRaises(ValueError):pf.validate_config(c)

    def test_public_code_manifest_refuses_secrets_and_traversal(self):
        pf.validate_application_files({"backend/index.js":"a"*64,"migrations/001_init.sql":"b"*64})
        for name in ("backend/.env","backend/../../etc/passwd.json","/etc/shadow","config/runtime.json"):
            with self.assertRaises(ValueError):pf.validate_application_files({name:"a"*64})
        with self.assertRaises(ValueError):pf.validate_application_files({"backend/index.js":"wrong"})

    def test_private_evidence_never_overwritten(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"report.json";pf.save(p,{"status":"first"})
            with self.assertRaises(FileExistsError):pf.save(p,{"status":"second"})
            self.assertEqual(json.loads(p.read_text())["status"],"first")
            self.assertEqual(p.stat().st_mode & 0o777,0o600)

    def test_subprocess_uses_fixed_unix_endpoint_and_no_tls_selectors(self):
        with patch.dict(os.environ,{"DOCKER_HOST":"tcp://other:2375","DOCKER_TLS_VERIFY":"1"}),patch.object(pf.subprocess,"check_output",return_value=b"metadata") as child:
            self.assertEqual(pf.docker("info"),"metadata")
            self.assertEqual(child.call_args.args[0][:2],["docker","--host=unix:///var/run/docker.sock"])
            self.assertNotIn("DOCKER_HOST",child.call_args.kwargs["env"])
            self.assertNotIn("DOCKER_TLS_VERIFY",child.call_args.kwargs["env"])

    def test_no_campaign_or_shell_mode(self):
        with self.assertRaisesRegex(ValueError,"METADATA_MODE_ONLY"):
            pf.launch_args(config(),Path("/private/new"),"edutrack-s7-test","campaign")

    @unittest.skipUnless(build_helper.platform.system() == "Linux", "native helper builder targets Linux")
    def test_trusted_go_archive_mismatch_stops_before_extract_or_execution(self):
        with tempfile.TemporaryDirectory() as d,patch.object(build_helper.subprocess,"check_output") as child:
            archive=Path(d)/"go.tar.gz";archive.write_bytes(b"not-an-archive")
            output=Path(d)/"new"
            with self.assertRaisesRegex(ValueError,"GO_ARCHIVE_MISMATCH"):
                build_helper.build(str(archive),"0"*64,"go1.27.4",str(output))
            child.assert_not_called();self.assertFalse(output.exists())

    @unittest.skipUnless(build_helper.platform.system() == "Linux", "native helper builder targets Linux")
    def test_traversal_archive_rejected_without_compiler_execution(self):
        with tempfile.TemporaryDirectory() as d,patch.object(build_helper.subprocess,"check_output") as child:
            archive=Path(d)/"go.tar.gz"
            with tarfile.open(archive,"w:gz") as tar:
                item=tarfile.TarInfo("go/../../escape");item.size=1;tar.addfile(item,io.BytesIO(b"x"))
            with self.assertRaisesRegex(ValueError,"GO_ARCHIVE_PATH_INVALID"):
                build_helper.build(str(archive),hashlib.sha256(archive.read_bytes()).hexdigest(),"go1.27.4",str(Path(d)/"new"))
            child.assert_not_called();self.assertFalse((Path(d).parent/"escape").exists())



    @unittest.skipUnless(build_helper.platform.system() == "Linux", "native helper builder targets Linux")
    def test_official_archive_root_directory_is_accepted_with_mock_compiler(self):
        # Archive structure is exercised for real; compiler calls are mocked.
        # This is not trusted-Go or actual-host build evidence.
        with tempfile.TemporaryDirectory() as directory:
            parent=Path(directory)
            archive=parent/"go.tar.gz"
            driver=b"synthetic-compiler-never-executed"
            with tarfile.open(archive,"w:gz") as tar:
                for name in ("go","go/bin"):
                    item=tarfile.TarInfo(name);item.type=tarfile.DIRTYPE;item.mode=0o755
                    tar.addfile(item)
                item=tarfile.TarInfo("go/bin/go");item.mode=0o755;item.size=len(driver)
                tar.addfile(item,io.BytesIO(driver))
            arch={"x86_64":"amd64","aarch64":"arm64"}.get(build_helper.platform.machine())
            if arch is None:self.skipTest("native test architecture unsupported")
            output=parent/"new-build"
            def command(args,**kwargs):
                if args[-1]=="version":return ("go version go1.27.4 linux/"+arch+"\n").encode()
                self.assertEqual(args[1:],[ "test","-v","." ])
                return b"SYNTHETIC UNIT CONTROL - NOT NATIVE GO BUILD\n"
            def compile_mock(args,**kwargs):
                self.assertEqual(args[1],"build")
                Path(args[args.index("-o")+1]).write_bytes(b"\x7fELFsynthetic-test-only")
            with patch.object(build_helper.subprocess,"check_output",side_effect=command) as controls,patch.object(build_helper.subprocess,"check_call",side_effect=compile_mock) as compile_call:
                receipt=build_helper.build(str(archive),hashlib.sha256(archive.read_bytes()).hexdigest(),"go1.27.4",str(output))
            self.assertEqual(controls.call_count,2)
            compile_call.assert_called_once()
            self.assertEqual(receipt["architecture"],arch)
            self.assertEqual(receipt["binarySha256"],hashlib.sha256((output/"tu-proc-probe").read_bytes()).hexdigest())
            self.assertEqual(receipt["qualification"],"NOT_RUN")

if __name__=="__main__":unittest.main()
