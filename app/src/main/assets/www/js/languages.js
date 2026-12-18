/* Language definitions, snippets and starter templates */
(function () {
  const SK = (window.SK = window.SK || {});
  const w = s => s.trim().split(/\s+/);
  const L = {};
  const def = (id, name, ext, o) => (L[id] = Object.assign({ id, name, ext }, o));
  const C_NUM_KW = 'if else for while do switch case default break continue return goto';

  def('python', 'Python', ['py', 'pyw'], {
    lc: ['#'], tq: ['"""', "'''"], sq: ['"', "'"],
    extra: [['pre', '@[A-Za-z_][\\w.]*']],
    kw: w('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'),
    types: w('int str float bool list dict set tuple bytes object type Exception'),
    bi: w('print len range open input map filter zip enumerate sorted sum min max abs isinstance super self cls')
  });
  def('cpp', 'C++', ['cpp', 'cc', 'cxx', 'hpp', 'h', 'hh'], {
    lc: ['//'], bc: true, sq: ['"', "'"],
    extra: [['pre', '^[ \\t]*#[ \\t]*[a-z]+'], ['str', '(?<=#[ \\t]*include[ \\t]*)<[^>\\n]+>']],
    kw: w('alignas alignof auto bool break case catch class const constexpr continue default delete do else enum explicit extern false for friend goto if inline namespace new noexcept nullptr operator private protected public return sizeof static struct switch template this throw true try typedef typename union using virtual void volatile while override final'),
    types: w('int long short char float double unsigned signed size_t string vector map set unique_ptr shared_ptr'),
    bi: w('std cout cin cerr endl printf scanf malloc free NULL')
  });
  def('c', 'C', ['c'], {
    lc: ['//'], bc: true, sq: ['"', "'"],
    extra: [['pre', '^[ \\t]*#[ \\t]*[a-z]+'], ['str', '(?<=#[ \\t]*include[ \\t]*)<[^>\\n]+>']],
    kw: w('auto break case const continue default do else enum extern for goto if inline register restrict return sizeof static struct switch typedef union volatile while'),
    types: w('int long short char float double unsigned signed void size_t FILE bool'),
    bi: w('printf scanf malloc calloc free NULL puts strlen strcpy memcpy')
  });
  def('java', 'Java', ['java'], {
    lc: ['//'], bc: true, sq: ['"', "'"], tq: ['"""'],
    extra: [['pre', '@[A-Za-z_]\\w*']],
    kw: w('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record true false null'),
    types: w('String Integer List Map ArrayList HashMap Object System Math Optional Scanner'),
    bi: w('out println print printf')
  });
  def('kotlin', 'Kotlin', ['kt', 'kts'], {
    lc: ['//'], bc: true, sq: ['"', "'"], tq: ['"""'],
    extra: [['pre', '@[A-Za-z_]\\w*']],
    kw: w('as break class continue do else false for fun if in interface is null object package return super this throw true try typealias val var when while by catch constructor finally get import init set where abstract companion const data enum final infix inline inner internal lateinit open operator out override private protected public sealed suspend vararg'),
    types: w('Int Long String Boolean Double Float List Map Set Array Unit Any Nothing Char'),
    bi: w('println print listOf mapOf setOf mutableListOf arrayOf require check')
  });
  const JS_KW = 'break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield async await get set from as';
  const JS_T = 'Array Object Promise Map Set Date JSON Math String Number Boolean Error RegExp Symbol';
  const JS_B = 'console document window require module process setTimeout setInterval fetch parseInt parseFloat';
  def('javascript', 'JavaScript', ['js', 'mjs', 'cjs', 'jsx'], {
    lc: ['//'], bc: true, sq: ['"', "'"], bt: true, kw: w(JS_KW), types: w(JS_T), bi: w(JS_B)
  });
  def('typescript', 'TypeScript', ['ts', 'tsx'], {
    lc: ['//'], bc: true, sq: ['"', "'"], bt: true,
    extra: [['pre', '@[A-Za-z_]\\w*']],
    kw: w(JS_KW + ' interface type enum implements private protected public readonly abstract declare namespace keyof infer is satisfies'),
    types: w(JS_T + ' unknown never any number string boolean void Record Partial Readonly'), bi: w(JS_B)
  });
  def('rust', 'Rust', ['rs'], {
    lc: ['//'], bc: true, sq: ['"'], chr: true,
    extra: [['pre', '#!?\\[[^\\]\\n]*\\]'], ['fn', '\\b[a-z_]\\w*!'], ['type', "'[a-z_]\\w*\\b(?!')"]],
    kw: w('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while'),
    types: w('i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box Rc Arc HashMap Some None Ok Err'),
    bi: []
  });
  def('go', 'Go', ['go'], {
    lc: ['//'], bc: true, sq: ['"'], bt: true, chr: true,
    kw: w('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil iota'),
    types: w('int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 string bool byte rune float32 float64 error any'),
    bi: w('fmt Println Printf Sprintf make len cap append new panic recover')
  });
  def('html', 'HTML', ['html', 'htm', 'xhtml'], {
    rules: [
      ['cmt', '<!--[\\s\\S]*?(?:-->|(?![\\s\\S]))'], ['pre', '<!DOCTYPE[^>]*>'],
      ['tag', '<\\/?[A-Za-z][\\w:-]*'], ['tag', '\\/?>'],
      ['attr', '[\\w:@.-]+(?=\\s*=)'], ['str', '"[^"\\n]*"?|\'[^\'\\n]*\'?'], ['num', '&[#\\w]+;']
    ]
  });
  def('css', 'CSS', ['css', 'scss'], {
    rules: [
      ['cmt', '\\/\\*[\\s\\S]*?(?:\\*\\/|(?![\\s\\S]))'], ['str', '"[^"\\n]*"?|\'[^\'\\n]*\'?'],
      ['pre', '@[\\w-]+'], ['num', '#[\\da-fA-F]{3,8}\\b'],
      ['prop', '(?<=[{;]\\s*|\\n\\s+)[\\w-]+(?=\\s*:)'],
      ['num', '(?<![\\w-])-?\\d*\\.?\\d+(?:px|r?em|%|vh|vw|vmin|vmax|ms|s|deg|fr)?'],
      ['fn', '[\\w-]+(?=\\()'], ['kw', '!important'], ['type', '[.#][\\w-]+']
    ]
  });
  def('php', 'PHP', ['php', 'phtml'], {
    lc: ['//', '#'], bc: true, sq: ['"', "'"],
    extra: [['pre', '<\\?php|\\?>|<\\?='], ['var', '\\$[A-Za-z_]\\w*']],
    kw: w('abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty extends final finally fn for foreach function global if implements include include_once instanceof interface isset list match namespace new or print private protected public require require_once return static switch throw trait try unset use var while xor yield true false null'),
    types: [], bi: w('strlen count array_map array_filter var_dump print_r implode explode json_encode json_decode')
  });
  def('ruby', 'Ruby', ['rb', 'rake'], {
    lc: ['#'], sq: ['"', "'"], noType: false,
    extra: [['cmt', '^=begin[\\s\\S]*?(?:^=end|(?![\\s\\S]))'], ['var', '@@?[A-Za-z_]\\w*'], ['prop', ':[A-Za-z_]\\w*[?!]?']],
    kw: w('BEGIN END alias and begin break case class def do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield'),
    types: [], bi: w('puts print p require require_relative attr_accessor attr_reader attr_writer lambda proc raise format')
  });
  def('swift', 'Swift', ['swift'], {
    lc: ['//'], bc: true, sq: ['"'], tq: ['"""'],
    extra: [['pre', '@[A-Za-z_]\\w*|#[a-zA-Z]+']],
    kw: w('associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public static struct subscript typealias var break case catch continue default defer do else fallthrough for guard if in repeat return throw switch where while Any as await false is nil self Self super throws true try async'),
    types: w('Int Double Float String Bool Array Dictionary Set Optional Character'), bi: w('print debugPrint fatalError')
  });
  def('sql', 'SQL', ['sql'], {
    lc: ['--'], bc: true, sq: ["'", '"'], ci: true, noType: true,
    kw: w('SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP INDEX VIEW JOIN INNER LEFT RIGHT FULL OUTER CROSS ON AS AND OR NOT NULL IS IN LIKE BETWEEN EXISTS GROUP BY ORDER HAVING LIMIT OFFSET DISTINCT UNION ALL CASE WHEN THEN ELSE END PRIMARY KEY FOREIGN REFERENCES DEFAULT UNIQUE CHECK CONSTRAINT BEGIN COMMIT ROLLBACK TRANSACTION WITH ASC DESC TRUE FALSE'),
    types: w('INT INTEGER BIGINT SMALLINT TEXT VARCHAR CHAR BOOLEAN DATE TIMESTAMP DECIMAL NUMERIC FLOAT REAL BLOB SERIAL'),
    bi: w('COUNT SUM AVG MIN MAX COALESCE NOW LENGTH UPPER LOWER ROUND')
  });
  def('bash', 'Shell Script', ['sh', 'bash', 'zsh'], {
    lc: ['#'], sq: ['"', "'"], noType: true,
    extra: [['cmt', '^#!.*'], ['var', '\\$(?:\\w+|\\{[^}\\n]*\\}|[@#?$!*0-9])'], ['attr', '(?<=\\s)--?[A-Za-z][\\w-]*']],
    kw: w('if then else elif fi for while until do done case esac in function select time return exit break continue local export readonly declare unset shift source alias'),
    types: [], bi: w('echo printf cd ls pwd cat grep sed awk find mkdir rm cp mv chmod chown curl wget git pkg apt python3 test read trap eval exec')
  });
  def('json', 'JSON', ['json', 'jsonc', 'webmanifest'], {
    rules: [
      ['prop', '"(?:[^"\\\\\\n]|\\\\.)*"(?=\\s*:)'], ['str', '"(?:[^"\\\\\\n]|\\\\.)*"?'],
      ['num', '-?\\b\\d+\\.?\\d*(?:[eE][+-]?\\d+)?\\b'], ['kw', '\\b(?:true|false|null)\\b']
    ]
  });
  def('markdown', 'Markdown', ['md', 'markdown', 'txt'], {
    rules: [
      ['str', '^```[\\s\\S]*?(?:^```|(?![\\s\\S]))'], ['kw', '^#{1,6}[^\\n]*'], ['cmt', '^>[^\\n]*'],
      ['str', '`[^`\\n]+`'], ['type', '\\*\\*[^*\\n]+\\*\\*'], ['fn', '\\[[^\\]\\n]*\\]\\([^)\\n]*\\)'],
      ['num', '^\\s*(?:[-*+]|\\d+\\.)\\s']
    ]
  });
  def('yaml', 'YAML', ['yaml', 'yml'], {
    rules: [
      ['cmt', '#[^\\n]*'], ['prop', '^[ \\t-]*[\\w.\\/-]+(?=\\s*:(?:\\s|$))'], ['str', '"(?:[^"\\\\\\n]|\\\\.)*"?|\'[^\'\\n]*\'?'],
      ['num', '(?<![\\w.])-?\\d+\\.?\\d*\\b'], ['kw', '\\b(?:true|false|null|yes|no|on|off)\\b'], ['var', '[&*][\\w-]+']
    ]
  });

  const EXT = {};
  Object.values(L).forEach(l => l.ext.forEach(e => (EXT[e] = l.id)));
  EXT.h = 'cpp';

  const S = {
    python: [['def', 'def ${name}():\n\t$0'], ['class', 'class Name:\n\tdef __init__(self):\n\t\t$0'], ['ifmain', 'if __name__ == "__main__":\n\t$0'], ['for', 'for i in range(10):\n\t$0'], ['try', 'try:\n\t$0\nexcept Exception as e:\n\tprint(e)'], ['with', 'with open("file.txt") as f:\n\t$0']],
    cpp: [['main', '#include <iostream>\n\nint main() {\n\t$0\n\treturn 0;\n}'], ['for', 'for (int i = 0; i < n; ++i) {\n\t$0\n}'], ['cout', 'std::cout << $0 << std::endl;'], ['class', 'class Name {\npublic:\n\tName() {}\n\t$0\n};'], ['vec', 'std::vector<int> v;']],
    c: [['main', '#include <stdio.h>\n\nint main(void) {\n\t$0\n\treturn 0;\n}'], ['for', 'for (int i = 0; i < n; i++) {\n\t$0\n}'], ['printf', 'printf("$0\\n");'], ['struct', 'typedef struct {\n\t$0\n} Name;']],
    java: [['main', 'public class Main {\n\tpublic static void main(String[] args) {\n\t\t$0\n\t}\n}'], ['sout', 'System.out.println($0);'], ['for', 'for (int i = 0; i < n; i++) {\n\t$0\n}'], ['try', 'try {\n\t$0\n} catch (Exception e) {\n\te.printStackTrace();\n}']],
    kotlin: [['main', 'fun main() {\n\t$0\n}'], ['fun', 'fun name(): Unit {\n\t$0\n}'], ['data', 'data class Name(val id: Int)'], ['when', 'when (x) {\n\t$0\n\telse -> {}\n}'], ['for', 'for (i in 0 until n) {\n\t$0\n}']],
    javascript: [['log', 'console.log($0);'], ['fn', 'function name() {\n\t$0\n}'], ['arrow', 'const name = () => {\n\t$0\n};'], ['for', 'for (let i = 0; i < n; i++) {\n\t$0\n}'], ['fetch', 'const res = await fetch(url);\nconst data = await res.json();'], ['class', 'class Name {\n\tconstructor() {\n\t\t$0\n\t}\n}']],
    typescript: [['log', 'console.log($0);'], ['iface', 'interface Name {\n\t$0\n}'], ['fn', 'function name(): void {\n\t$0\n}'], ['arrow', 'const name = (): void => {\n\t$0\n};'], ['type', 'type Name = {\n\t$0\n};'], ['enum', 'enum Name {\n\t$0\n}']],
    rust: [['main', 'fn main() {\n\t$0\n}'], ['fn', 'fn name() {\n\t$0\n}'], ['struct', 'struct Name {\n\t$0\n}'], ['impl', 'impl Name {\n\t$0\n}'], ['match', 'match x {\n\t$0\n\t_ => {}\n}'], ['println', 'println!("{}", $0);']],
    go: [['main', 'package main\n\nimport "fmt"\n\nfunc main() {\n\t$0\n}'], ['func', 'func name() {\n\t$0\n}'], ['for', 'for i := 0; i < n; i++ {\n\t$0\n}'], ['iferr', 'if err != nil {\n\treturn err\n}'], ['struct', 'type Name struct {\n\t$0\n}']],
    html: [['html5', '<!DOCTYPE html>\n<html lang="en">\n<head>\n\t<meta charset="UTF-8">\n\t<meta name="viewport" content="width=device-width, initial-scale=1">\n\t<title>Document</title>\n</head>\n<body>\n\t$0\n</body>\n</html>'], ['link', '<link rel="stylesheet" href="style.css">'], ['script', '<script src="app.js"></script>'], ['ul', '<ul>\n\t<li>$0</li>\n</ul>'], ['btn', '<button type="button">$0</button>']],
    css: [['flex', 'display: flex;\nalign-items: center;\njustify-content: center;'], ['grid', 'display: grid;\ngrid-template-columns: repeat(auto-fit, minmax(200px, 1fr));\ngap: 1rem;'], ['media', '@media (max-width: 600px) {\n\t$0\n}'], ['vars', ':root {\n\t--accent: #007acc;\n}']],
    php: [['php', '<?php\n\n$0'], ['fn', 'function name($arg) {\n\t$0\n}'], ['foreach', 'foreach ($items as $item) {\n\t$0\n}'], ['class', 'class Name {\n\tpublic function __construct() {\n\t\t$0\n\t}\n}']],
    ruby: [['def', 'def name\n\t$0\nend'], ['class', 'class Name\n\tdef initialize\n\t\t$0\n\tend\nend'], ['each', 'items.each do |item|\n\t$0\nend'], ['puts', 'puts $0']],
    swift: [['func', 'func name() {\n\t$0\n}'], ['struct', 'struct Name {\n\t$0\n}'], ['guard', 'guard let x = y else {\n\treturn\n}'], ['for', 'for i in 0..<n {\n\t$0\n}'], ['print', 'print($0)']],
    sql: [['sel', 'SELECT *\nFROM table_name\nWHERE $0;'], ['ins', 'INSERT INTO table_name (col1, col2)\nVALUES ($0);'], ['upd', 'UPDATE table_name\nSET col = value\nWHERE $0;'], ['ct', 'CREATE TABLE name (\n\tid INTEGER PRIMARY KEY,\n\t$0\n);'], ['join', 'SELECT a.*, b.*\nFROM a\nJOIN b ON a.id = b.a_id;']],
    bash: [['shebang', '#!/usr/bin/env bash\nset -euo pipefail\n\n$0'], ['if', 'if [ $0 ]; then\n\t\nfi'], ['for', 'for i in {1..10}; do\n\t$0\ndone'], ['fn', 'name() {\n\t$0\n}'], ['case', 'case "$1" in\n\t$0)\n\t\t;;\nesac']],
    json: [['obj', '{\n\t"key": "$0"\n}'], ['arr', '[\n\t$0\n]']],
    markdown: [['link', '[text](https://)'], ['img', '![alt](url)'], ['code', '```\n$0\n```'], ['table', '| Col | Col |\n| --- | --- |\n| $0 |  |'], ['todo', '- [ ] $0']],
    yaml: [['list', 'items:\n\t- $0'], ['svc', 'service:\n\tname: app\n\tport: 8080'], ['gha', 'name: CI\non: [push]\njobs:\n\tbuild:\n\t\truns-on: ubuntu-latest\n\t\tsteps:\n\t\t\t- uses: actions/checkout@v4']]
  };

  const T = {
    python: 'def main():\n    print("Hello from The Skeptic!")\n\n\nif __name__ == "__main__":\n    main()\n',
    cpp: '#include <iostream>\n\nint main() {\n    std::cout << "Hello from The Skeptic!" << std::endl;\n    return 0;\n}\n',
    c: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello from The Skeptic!\\n");\n    return 0;\n}\n',
    java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from The Skeptic!");\n    }\n}\n',
    kotlin: 'fun main() {\n    println("Hello from The Skeptic!")\n}\n',
    javascript: 'const greet = name => `Hello, ${name}!`;\nconsole.log(greet("The Skeptic"));\n',
    typescript: 'const greet = (name: string): string => `Hello, ${name}!`;\nconsole.log(greet("The Skeptic"));\n',
    rust: 'fn main() {\n    println!("Hello from The Skeptic!");\n}\n',
    go: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello from The Skeptic!")\n}\n',
    html: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>The Skeptic</title>\n  <style>\n    body { font-family: sans-serif; background: #1e1e1e; color: #ddd; text-align: center; padding: 3rem; }\n  </style>\n</head>\n<body>\n  <h1>Hello from The Skeptic!</h1>\n  <button onclick="alert(\'It works\')">Tap me</button>\n</body>\n</html>\n',
    css: ':root {\n  --accent: #007acc;\n}\n\nbody {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n  color: var(--accent);\n}\n',
    php: '<?php\n\n$name = "The Skeptic";\necho "Hello from $name!\\n";\n',
    ruby: 'name = "The Skeptic"\nputs "Hello from #{name}!"\n',
    swift: 'let name = "The Skeptic"\nprint("Hello from \\(name)!")\n',
    sql: '-- Run with sqlite3 through Termux\nCREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT);\nINSERT INTO users (name) VALUES (\'Ada\'), (\'Linus\');\nSELECT * FROM users;\n',
    bash: '#!/usr/bin/env bash\nname="The Skeptic"\necho "Hello from $name!"\n',
    json: '{\n  "name": "the-skeptic",\n  "version": "1.0.0",\n  "tags": ["ide", "mobile"]\n}\n',
    markdown: '# The Skeptic\n\nA **mobile IDE** with a `terminal`, linter and AI helper.\n\n- [x] Write code\n- [ ] Ship it\n',
    yaml: 'name: the-skeptic\nversion: 1.0.0\nfeatures:\n  - editor\n  - terminal\n  - ai\n'
  };

  SK.LANGS = L;
  SK.EXT = EXT;
  SK.SNIPPETS = S;
  SK.TEMPLATES = T;
  SK.langOf = path => {
    const m = /\.([A-Za-z0-9]+)$/.exec(path || '');
    return (m && EXT[m[1].toLowerCase()]) || 'markdown';
  };
  SK.extOf = id => (L[id] ? L[id].ext[0] : 'txt');
})();
