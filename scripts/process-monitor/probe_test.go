package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

func stat(pid, ppid int, name string, start uint64) string {
	f := strings.Fields("S 0 0 0 0 0 0 0 0 0 0 10 4 3 2 0 0 0 0 100 0 5")
	f[1] = fmt.Sprint(ppid)
	f[19] = fmt.Sprint(start)
	return fmt.Sprintf("%d (%s) %s", pid, name, strings.Join(f, " "))
}
func TestStatHandlesClosingParenthesesAndCorrectCounters(t *testing.T) {
	p, e := parseStat(stat(40, 1, "name with ) bracket", 900))
	if e != nil {
		t.Fatal(e)
	}
	if p.PID != 40 || p.PPID != 1 || p.Name != "name with ) bracket" || p.StartTicks != 900 || p.UserTicks != 10 || p.SystemTicks != 4 || p.WaitedUserTicks != 3 || p.WaitedSystemTicks != 2 {
		t.Fatalf("wrong stat: %+v", p)
	}
}
func TestInvalidStatCannotProduceInventedCounters(t *testing.T) {
	for _, s := range []string{"", "1 broken", "0 (x) S 1", strings.Replace(stat(1, 0, "node", 1), " S ", " S bad ", 1)} {
		if _, e := parseStat(s); e == nil {
			t.Fatalf("accepted %q", s)
		}
	}
}
func TestTreeIncludesWorkersAndGrandchildrenButNotOtherRoles(t *testing.T) {
	all := map[int]process{1: {PID: 1, Name: "postgres"}, 2: {PID: 2, PPID: 1}, 3: {PID: 3, PPID: 2}, 9: {PID: 9, PPID: 0}}
	x := tree(all, 1)
	if len(x) != 3 || x[0].PID != 1 || x[1].PID != 2 || x[2].PID != 3 {
		t.Fatalf("wrong tree %+v", x)
	}
	if len(tree(all, 99)) != 0 {
		t.Fatal("invented missing root")
	}
}
func TestTreeCannotLoopOrDoubleCountCycle(t *testing.T) {
	x := tree(map[int]process{1: {PID: 1, PPID: 2}, 2: {PID: 2, PPID: 1}}, 1)
	if len(x) != 2 {
		t.Fatalf("wrong cyclic traversal %+v", x)
	}
}
func TestMemoryUsesRoleValuesAndNeverTurnsMissingPSSIntoZero(t *testing.T) {
	a := uint64(80)
	s := summarize([]process{{PID: 1, RSSBytes: 100, PSSBytes: &a}, {PID: 2, RSSBytes: 100}})
	if s.RSSSumBytes != 200 || s.PSSKnownSumBytes != 80 || s.PSSComplete || s.PSSObservedProcesses != 1 {
		t.Fatalf("wrong coverage %+v", s)
	}
}
func TestWaitedChildrenKeepLifetimeCPUAcrossReaping(t *testing.T) {
	before := summarize([]process{{PID: 1, UserTicks: 10, WaitedUserTicks: 2}, {PID: 2, PPID: 1, UserTicks: 3, WaitedUserTicks: 1}})
	after := summarize([]process{{PID: 1, UserTicks: 10, WaitedUserTicks: 6}})
	if before.LifetimeTicksWithWaitedChildren != 16 || before.LifetimeTicksWithWaitedChildren != after.LifetimeTicksWithWaitedChildren {
		t.Fatalf("reaping changed lifetime %+v %+v", before, after)
	}
}
func procFixture(t *testing.T) (string, int) {
	dir := t.TempDir()
	pid := 2147483000
	d := filepath.Join(dir, fmt.Sprint(pid))
	if e := os.Mkdir(d, 0700); e != nil {
		t.Fatal(e)
	}
	for n, v := range map[string]string{"stat": stat(pid, 0, "postgres", 100), "status": fmt.Sprintf("Name:\tpostgres\nUid:\t70\t70\t70\t70\nNSpid:\t%d\t1\nVmRSS:\t20 kB\n", pid), "smaps_rollup": "Pss: 12 kB\n"} {
		if e := os.WriteFile(filepath.Join(d, n), []byte(v), 0600); e != nil {
			t.Fatal(e)
		}
	}
	return dir, pid
}
func TestReadProcessReportsPSSAndNamespaceIdentity(t *testing.T) {
	d, pid := procFixture(t)
	p, e := readProcess(d, pid)
	if e != nil {
		t.Fatal(e)
	}
	if p.RSSBytes != 20480 || p.PSSBytes == nil || *p.PSSBytes != 12288 || p.UID != 70 || len(p.NamespacePIDs) != 2 || p.NamespacePIDs[1] != 1 {
		t.Fatalf("wrong process %+v", p)
	}
}
func TestLiveProcessWithUnavailablePSSRemainsUnknown(t *testing.T) {
	d, pid := procFixture(t)
	if e := os.Remove(filepath.Join(d, fmt.Sprint(pid), "smaps_rollup")); e != nil {
		t.Fatal(e)
	}
	p, e := readProcess(d, pid)
	if e != nil {
		t.Fatal(e)
	}
	if p.PSSBytes != nil || p.PSSError == "" {
		t.Fatalf("invented PSS %+v", p)
	}
}
func TestPIDReuseDuringReadIsRefused(t *testing.T) {
	d, pid := procFixture(t)
	original := readFile
	reads := 0
	defer func() { readFile = original }()
	readFile = func(p string) ([]byte, error) {
		if strings.HasSuffix(p, "/stat") {
			reads++
			if reads == 2 {
				return []byte(stat(pid, 0, "postgres", 200)), nil
			}
		}
		return original(p)
	}
	if _, e := readProcess(d, pid); e == nil || e.Error() != "PID_REUSED_DURING_SAMPLE" {
		t.Fatalf("reuse not refused: %v", e)
	}
}
func TestRootNameMismatchCannotLabelOtherProcessAsDB(t *testing.T) {
	d, pid := procFixture(t)
	if _, e := capture(d, pid, "k6", false); e == nil || e.Error() != "ROOT_NAME_MISMATCH" {
		t.Fatalf("mismatch accepted: %v", e)
	}
}

func TestDepartedProcessIsDistinguishedFromUnreadableStat(t *testing.T) {
	d, pid := procFixture(t)
	original := readFile
	defer func() { readFile = original }()
	for _, tc := range []struct {
		cause error
		want  string
	}{
		{os.ErrNotExist, "PROCESS_DEPARTED_BEFORE_STAT"},
		{os.ErrPermission, "STAT_UNAVAILABLE"},
	} {
		readFile = func(p string) ([]byte, error) {
			if strings.HasSuffix(p, "/stat") {
				return nil, &os.PathError{Op: "open", Path: p, Err: tc.cause}
			}
			return original(p)
		}
		if _, err := readProcess(d, pid); err == nil || err.Error() != tc.want {
			t.Fatalf("wanted %s, got %v", tc.want, err)
		}
	}
}

func TestDepartureDuringReadDoesNotConcealPermissionFailure(t *testing.T) {
	d, pid := procFixture(t)
	original := readFile
	defer func() { readFile = original }()
	for _, tc := range []struct {
		file  string
		cause error
		want  string
	}{
		{"status", os.ErrNotExist, "PROCESS_DEPARTED_DURING_STATUS"},
		{"status", os.ErrPermission, "STATUS_UNAVAILABLE"},
		{"second-stat", os.ErrNotExist, "PROCESS_DEPARTED_DURING_SAMPLE"},
		{"second-stat", os.ErrPermission, "PROCESS_LEFT_DURING_SAMPLE"},
	} {
		reads := 0
		readFile = func(p string) ([]byte, error) {
			if strings.HasSuffix(p, "/stat") {
				reads++
			}
			if (tc.file == "status" && strings.HasSuffix(p, "/status")) || (tc.file == "second-stat" && strings.HasSuffix(p, "/stat") && reads == 2) {
				return nil, &os.PathError{Op: "open", Path: p, Err: tc.cause}
			}
			return original(p)
		}
		if _, err := readProcess(d, pid); err == nil || err.Error() != tc.want {
			t.Fatalf("wanted %s, got %v", tc.want, err)
		}
	}
}

func TestDepartedCensusEntryRemainsAnExplicitOmission(t *testing.T) {
	d, _ := procFixture(t)
	if err := os.Mkdir(filepath.Join(d, "2147483001"), 0700); err != nil {
		t.Fatal(err)
	}
	s, err := capture(d, 0, "", true)
	if err != nil {
		t.Fatal(err)
	}
	if len(s.CensusErrors) != 1 || s.CensusErrors[0].Reason != "PROCESS_DEPARTED_BEFORE_STAT" {
		t.Fatalf("departure erased or relabelled: %+v", s.CensusErrors)
	}
	if len(s.Processes) != 1 {
		t.Fatalf("invented a departed process or its memory: %+v", s.Processes)
	}
}

func TestENOENTAloneCannotConcealVisibleOrUncertainPID(t *testing.T) {
	d, pid := procFixture(t)
	originalRead, originalCheck := readFile, checkPIDExistence
	defer func() { readFile = originalRead; checkPIDExistence = originalCheck }()
	readFile = func(p string) ([]byte, error) {
		if strings.HasSuffix(p, "/stat") {
			return nil, &os.PathError{Op: "open", Path: p, Err: os.ErrNotExist}
		}
		return originalRead(p)
	}
	for _, result := range []error{nil, syscall.EPERM, syscall.EINVAL} {
		checkPIDExistence = func(int) error { return result }
		if _, err := readProcess(d, pid); err == nil || err.Error() != "STAT_UNAVAILABLE" {
			t.Fatalf("uncertain PID accepted as departed: %v", err)
		}
	}
	checkPIDExistence = func(int) error { return syscall.ESRCH }
	if _, err := readProcess(d, pid); err == nil || err.Error() != "PROCESS_DEPARTED_BEFORE_STAT" {
		t.Fatalf("confirmed missing PID not classified: %v", err)
	}
}

func TestExistenceProbeNeverTargetsProcessGroups(t *testing.T) {
	original := checkPIDExistence
	defer func() { checkPIDExistence = original }()
	checkPIDExistence = func(int) error { t.Fatal("process group probe called"); return nil }
	for _, pid := range []int{0, -1, -20} {
		if confirmedDeparture(pid, os.ErrNotExist) {
			t.Fatal("process group classified")
		}
	}
}
