// Linux /proc metadata only. No environment, command arguments, process memory,
// SQL, network, process signals or cgroup changes are read/performed. After
// ENOENT only, kill(pid, 0) checks existence without delivering any signal.
package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type process struct {
	PID               int     `json:"pid"`
	PPID              int     `json:"ppid"`
	Name              string  `json:"name"`
	State             string  `json:"state"`
	StartTicks        uint64  `json:"startTicks"`
	UserTicks         uint64  `json:"userTicks"`
	SystemTicks       uint64  `json:"systemTicks"`
	WaitedUserTicks   uint64  `json:"waitedUserTicks"`
	WaitedSystemTicks uint64  `json:"waitedSystemTicks"`
	RSSBytes          uint64  `json:"rssBytes"`
	PSSBytes          *uint64 `json:"pssBytes"`
	PSSError          string  `json:"pssError,omitempty"`
	UID               int     `json:"uid"`
	NamespacePIDs     []int   `json:"namespacePids"`
	CgroupMembership  string  `json:"cgroupMembership,omitempty"`
}
type summary struct {
	Processes                       int    `json:"processes"`
	SelfTicks                       uint64 `json:"selfTicks"`
	LifetimeTicksWithWaitedChildren uint64 `json:"lifetimeTicksWithWaitedChildren"`
	RSSSumBytes                     uint64 `json:"rssSumBytes"`
	PSSKnownSumBytes                uint64 `json:"pssKnownSumBytes"`
	PSSObservedProcesses            int    `json:"pssObservedProcesses"`
	PSSComplete                     bool   `json:"pssComplete"`
	MemoryNote                      string `json:"memoryNote"`
}
type omission struct {
	PID    int    `json:"pid"`
	Reason string `json:"reason"`
}
type snapshot struct {
	Version            int        `json:"version"`
	Scope              string     `json:"scope"`
	StartedAt          string     `json:"startedAt"`
	FinishedAt         string     `json:"finishedAt"`
	DurationMicros     int64      `json:"durationMicros"`
	UptimeSeconds      string     `json:"uptimeSeconds"`
	BootID             string     `json:"bootId"`
	PIDNamespace       string     `json:"pidNamespace"`
	SamplerPID         int        `json:"samplerPid"`
	SamplerExcluded    bool       `json:"samplerExcluded"`
	RootPID            int        `json:"rootPid"`
	ExpectedName       string     `json:"expectedName,omitempty"`
	RootInstanceStable bool       `json:"rootInstanceStable"`
	Processes          []process  `json:"processes"`
	Summary            summary    `json:"summary"`
	CensusErrors       []omission `json:"censusErrors"`
	Limitations        []string   `json:"limitations"`
}

var readFile = os.ReadFile

func number(s string) (uint64, error) { return strconv.ParseUint(s, 10, 64) }
func parseStat(text string) (process, error) {
	left, right := strings.Index(text, "("), strings.LastIndex(text, ")")
	if left < 1 || right <= left {
		return process{}, errors.New("INVALID_STAT")
	}
	pid, e := strconv.Atoi(strings.TrimSpace(text[:left]))
	if e != nil || pid < 1 {
		return process{}, errors.New("INVALID_PID")
	}
	f := strings.Fields(text[right+1:])
	if len(f) < 22 {
		return process{}, errors.New("SHORT_STAT")
	}
	ppid, e := strconv.Atoi(f[1])
	if e != nil || ppid < 0 {
		return process{}, errors.New("INVALID_PPID")
	}
	values := make([]uint64, 6)
	for i, index := range []int{11, 12, 13, 14, 19, 21} {
		values[i], e = number(f[index])
		if e != nil {
			return process{}, errors.New("INVALID_COUNTER")
		}
	}
	return process{PID: pid, PPID: ppid, Name: text[left+1 : right], State: f[0], UserTicks: values[0], SystemTicks: values[1], WaitedUserTicks: values[2], WaitedSystemTicks: values[3], StartTicks: values[4], RSSBytes: values[5] * uint64(os.Getpagesize())}, nil
}

var checkPIDExistence = func(pid int) error { return syscall.Kill(pid, 0) }

func confirmedDeparture(pid int, err error) bool {
	// ENOENT alone can conceal a procfs visibility/permission restriction.
	// Only a same-namespace ESRCH from the non-signalling probe confirms that
	// the PID is absent now. EPERM, success and unknown failures stay errors.
	return pid > 0 && errors.Is(err, os.ErrNotExist) && errors.Is(checkPIDExistence(pid), syscall.ESRCH)
}

func readProcess(proc string, pid int) (process, error) {
	base := filepath.Join(proc, strconv.Itoa(pid))
	b, e := readFile(filepath.Join(base, "stat"))
	if e != nil {
		if confirmedDeparture(pid, e) {
			return process{}, errors.New("PROCESS_DEPARTED_BEFORE_STAT")
		}
		return process{}, errors.New("STAT_UNAVAILABLE")
	}
	p, e := parseStat(string(b))
	if e != nil {
		return process{}, e
	}
	s, e := readFile(filepath.Join(base, "status"))
	if e != nil {
		if confirmedDeparture(pid, e) {
			return process{}, errors.New("PROCESS_DEPARTED_DURING_STATUS")
		}
		return process{}, errors.New("STATUS_UNAVAILABLE")
	}
	for _, line := range strings.Split(string(s), "\n") {
		f := strings.Fields(line)
		if len(f) < 2 {
			continue
		}
		switch f[0] {
		case "Uid:":
			p.UID, e = strconv.Atoi(f[1])
			if e != nil {
				return process{}, errors.New("INVALID_UID")
			}
		case "NSpid:":
			for _, v := range f[1:] {
				n, err := strconv.Atoi(v)
				if err != nil || n < 1 {
					return process{}, errors.New("INVALID_NAMESPACE_PID")
				}
				p.NamespacePIDs = append(p.NamespacePIDs, n)
			}
		case "VmRSS:":
			if len(f) != 3 || f[2] != "kB" {
				return process{}, errors.New("INVALID_RSS_UNIT")
			}
			n, err := number(f[1])
			if err != nil {
				return process{}, err
			}
			p.RSSBytes = n * 1024
		}
	}
	rollup, e := readFile(filepath.Join(base, "smaps_rollup"))
	if e != nil {
		p.PSSError = "PSS_NOT_READABLE"
	} else {
		for _, line := range strings.Split(string(rollup), "\n") {
			f := strings.Fields(line)
			if len(f) == 3 && f[0] == "Pss:" && f[2] == "kB" {
				n, err := number(f[1])
				if err == nil {
					v := n * 1024
					p.PSSBytes = &v
				}
				break
			}
		}
		if p.PSSBytes == nil {
			p.PSSError = "PSS_FIELD_MISSING"
		}
	}
	if group, err := readFile(filepath.Join(base, "cgroup")); err == nil {
		p.CgroupMembership = strings.TrimSpace(string(group))
	}
	// A zombie has no address space. Do not invent zero PSS for a live process.
	if p.State == "Z" && p.RSSBytes == 0 {
		zero := uint64(0)
		p.PSSBytes = &zero
		p.PSSError = ""
	}
	b, e = readFile(filepath.Join(base, "stat"))
	if e != nil {
		if confirmedDeparture(pid, e) {
			return process{}, errors.New("PROCESS_DEPARTED_DURING_SAMPLE")
		}
		return process{}, errors.New("PROCESS_LEFT_DURING_SAMPLE")
	}
	end, e := parseStat(string(b))
	if e != nil || end.PID != p.PID || end.StartTicks != p.StartTicks {
		return process{}, errors.New("PID_REUSED_DURING_SAMPLE")
	}
	return p, nil
}
func tree(all map[int]process, root int) []process {
	selected := map[int]bool{}
	var walk func(int)
	walk = func(pid int) {
		if selected[pid] {
			return
		}
		if _, ok := all[pid]; !ok {
			return
		}
		selected[pid] = true
		for child, p := range all {
			if p.PPID == pid && child != pid {
				walk(child)
			}
		}
	}
	walk(root)
	result := []process{}
	for pid := range selected {
		result = append(result, all[pid])
	}
	sort.Slice(result, func(i, j int) bool { return result[i].PID < result[j].PID })
	return result
}
func summarize(items []process) summary {
	s := summary{Processes: len(items), MemoryNote: "RSS sum includes shared pages and can double-count PostgreSQL shared memory. PSS is proportional attribution, not private/exclusive RAM. Missing PSS is not zero."}
	for _, p := range items {
		s.SelfTicks += p.UserTicks + p.SystemTicks
		s.LifetimeTicksWithWaitedChildren += p.UserTicks + p.SystemTicks + p.WaitedUserTicks + p.WaitedSystemTicks
		s.RSSSumBytes += p.RSSBytes
		if p.PSSBytes != nil {
			s.PSSKnownSumBytes += *p.PSSBytes
			s.PSSObservedProcesses++
		}
	}
	s.PSSComplete = s.PSSObservedProcesses == len(items)
	return s
}
func capture(proc string, root int, expected string, allMode bool) (snapshot, error) {
	start := time.Now()
	s := snapshot{Version: 1, Scope: "READ_ONLY_PROCESS_TREE", StartedAt: start.UTC().Format(time.RFC3339Nano), RootPID: root, ExpectedName: expected, SamplerPID: os.Getpid(), SamplerExcluded: true, Processes: []process{}, CensusErrors: []omission{}}
	var initial process
	if !allMode {
		var e error
		initial, e = readProcess(proc, root)
		if e != nil {
			return s, e
		}
		if expected != "" && initial.Name != expected {
			return s, errors.New("ROOT_NAME_MISMATCH")
		}
	}
	entries, e := os.ReadDir(proc)
	if e != nil {
		return s, errors.New("PROC_CENSUS_UNAVAILABLE")
	}
	if len(entries) > 50000 {
		return s, errors.New("PROC_CENSUS_TOO_LARGE")
	}
	items := map[int]process{}
	for _, entry := range entries {
		pid, err := strconv.Atoi(entry.Name())
		if err != nil || pid < 1 || pid == os.Getpid() {
			continue
		}
		p, err := readProcess(proc, pid)
		if err != nil {
			s.CensusErrors = append(s.CensusErrors, omission{pid, err.Error()})
			continue
		}
		items[pid] = p
	}
	if allMode {
		s.Scope = "VISIBLE_HOST_PROCESS_CENSUS"
		s.RootPID = 0
		for _, p := range items {
			s.Processes = append(s.Processes, p)
		}
		sort.Slice(s.Processes, func(i, j int) bool { return s.Processes[i].PID < s.Processes[j].PID })
	} else {
		p, ok := items[root]
		if !ok || p.StartTicks != initial.StartTicks {
			return s, errors.New("ROOT_INSTANCE_CHANGED")
		}
		final, err := readProcess(proc, root)
		if err != nil || final.StartTicks != initial.StartTicks {
			return s, errors.New("ROOT_INSTANCE_CHANGED")
		}
		s.RootInstanceStable = true
		s.Processes = tree(items, root)
	}
	if b, err := readFile(filepath.Join(proc, "uptime")); err == nil {
		f := strings.Fields(string(b))
		if len(f) > 0 {
			s.UptimeSeconds = f[0]
		}
	}
	if b, err := readFile(filepath.Join(proc, "sys/kernel/random/boot_id")); err == nil {
		s.BootID = strings.TrimSpace(string(b))
	}
	if v, err := os.Readlink(filepath.Join(proc, "self/ns/pid")); err == nil {
		s.PIDNamespace = v
	}
	s.Summary = summarize(s.Processes)
	s.FinishedAt = time.Now().UTC().Format(time.RFC3339Nano)
	s.DurationMicros = time.Since(start).Microseconds()
	s.Limitations = []string{"Non-atomic /proc snapshot; births/exits/reaping between reads and between samples must be reviewed.", "Counters are cumulative USER_HZ ticks; interval CPU is computed only from matching process instances or stable whole-tree lifetime counters.", "A process's waited-child CPU counts reaped descendants; do not add a live descendant's self CPU twice when using summaries.", "No Docker HostConfig limit is treated as an enforced limit. Host/cgroup measurements are separate from role memory.", "No environment, command arguments or raw process memory are read. Sampler process is excluded."}
	return s, nil
}
func main() {
	root := flag.Int("root", 0, "PID root in this namespace")
	expected := flag.String("expected-name", "", "Expected root comm")
	all := flag.Bool("all", false, "Capture visible host process census")
	flag.Parse()
	if flag.NArg() != 0 || (!*all && (*root < 1 || *expected == "")) || (*all && (*root != 0 || *expected != "")) {
		fmt.Fprintln(os.Stderr, "PROC_METADATA_USAGE_INVALID")
		os.Exit(1)
	}
	s, e := capture("/proc", *root, *expected, *all)
	if e != nil {
		fmt.Fprintln(os.Stderr, "PROC_METADATA_CAPTURE_FAILED: "+e.Error())
		os.Exit(1)
	}
	if e = json.NewEncoder(os.Stdout).Encode(s); e != nil {
		os.Exit(1)
	}
}
