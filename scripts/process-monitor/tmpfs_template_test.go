package main

import ("bytes";"encoding/json";"regexp";"text/template";"os";"testing")

// Exercise the actual Python Docker inspect Tmpfs action with Docker-style
// missingkey=error, rather than mocking the returned inspect JSON.
func TestInspectOptionalTmpfsWithStrictTemplate(t *testing.T) {
 source,err:=os.ReadFile("preflight.py");if err!=nil {t.Fatal(err)}
 action:=regexp.MustCompile(`"tmpfs":(\{\{[^\n]*?\}\})`).FindSubmatch(source)
 if len(action)!=2 {t.Fatal("inspect Tmpfs action not found")}
 render:=func(host map[string]any) any {
  tpl,err:=template.New("inspect").Funcs(template.FuncMap{"json":func(v any)(string,error){b,e:=json.Marshal(v);return string(b),e}}).Option("missingkey=error").Parse(string(action[1]));if err!=nil {t.Fatal(err)}
  var out bytes.Buffer
  if err:=tpl.Execute(&out,map[string]any{"HostConfig":host});err!=nil {t.Fatal(err)}
  var value any;if err:=json.Unmarshal(out.Bytes(),&value);err!=nil {t.Fatal(err)};return value
 }
 t.Run("absent",func(t *testing.T){if render(map[string]any{})!=nil {t.Fatal("missing is not null")}})
 t.Run("null",func(t *testing.T){if render(map[string]any{"Tmpfs":nil})!=nil {t.Fatal("null changed")}})
 t.Run("present",func(t *testing.T){v:=render(map[string]any{"Tmpfs":map[string]string{"/tmp":"rw,size=16m"}});m,ok:=v.(map[string]any);if !ok||len(m)!=1||m["/tmp"]!="rw,size=16m" {t.Fatal("tmpfs map was changed")}})
}
