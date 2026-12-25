"""在 nginx 里给本站加一段（或去掉一段）路由。

用法：nginx_route.py add|remove 工作目录 域名 路径 端口
工作目录里要有 nginx -T 的输出，文件名 dump。
要改的配置文件路径打印出来；改好的内容写到 工作目录/new。已经是想要的样子就不写 new。
"""
import re
import sys
from pathlib import Path

MARK, END = '# >>> manufacturing-arena', '# <<< manufacturing-arena'
OURS = re.compile(rf'\n[ \t]*{re.escape(MARK)}.*?{re.escape(END)}[^\n]*(?=\n)', re.S)


def block(base, port):
    return f'''
    {MARK}
    location = {base.rstrip('/')} {{ return 302 {base}; }}
    location ^~ {base} {{
        proxy_pass http://127.0.0.1:{port}/;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        client_max_body_size 1m;
        proxy_read_timeout 90s;
    }}
    {END}'''


def servers(dump, domain):
    """找出这个域名的 HTTPS 站点：(文件, 全文, 大括号里的起止位置)。"""
    found, seen = [], set()
    parts = re.split(r'^# configuration file (.+):\s*$', dump, flags=re.M)
    for name in parts[1::2]:
        path = Path(name).resolve()
        if path in seen or not path.is_file():
            continue
        seen.add(path)
        raw = path.read_text(encoding='utf-8', errors='surrogateescape')
        # 注释和引号里的大括号不算数
        clean = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|#[^\n]*', lambda m: ' ' * len(m[0]), raw)
        for m in re.finditer(r'(?<![\w-])server\s*\{', clean):
            depth, end = 1, m.end()
            while depth and end < len(clean):
                depth += (clean[end] == '{') - (clean[end] == '}')
                end += 1
            top = clean[m.end():end - 1]
            while re.search(r'\{[^{}]*\}', top):         # 只看 server 自己这一层
                top = re.sub(r'\{[^{}]*\}', '', top)
            names = [n for x in re.findall(r'\bserver_name\s+([^;]+);', top) for n in x.split()]
            if domain in names and re.search(r'\blisten\s+(?:\S+:)?443\b[^;]*\bssl\b', top):
                found.append((path, raw, m.end(), end - 1))
    return found


def main():
    action, work, domain, base, port = sys.argv[1:]
    found = servers((Path(work) / 'dump').read_text(encoding='utf-8', errors='surrogateescape'), domain)
    if len(found) != 1:
        print(f'在 nginx 里找到 {len(found)} 个 {domain} 的 HTTPS 站点，应该正好是 1 个。请把 nginx -T 里 listen 和 server_name 的几行发给我看看')
        return 1
    path, raw, start, end = found[0]
    body = raw[start:end]
    rest = OURS.sub('', body)
    if action == 'add':
        if re.search(rf'location\s+(?:=|\^~|~\*?)?\s*{re.escape(base.rstrip("/"))}(?:/|\s|\{{)', rest):
            print(f'{path} 里已经有别的 {base} 配置，为了不覆盖它先停下。可以换一个路径：BASE=/kecheng/ bash deploy/install.sh')
            return 1
        body = block(base, port) + rest
    else:
        body = rest
    fresh = raw[:start] + body + raw[end:]
    if fresh != raw:
        (Path(work) / 'new').write_text(fresh, encoding='utf-8', errors='surrogateescape')
    print(path)
    return 0


if __name__ == '__main__':
    sys.exit(main())
