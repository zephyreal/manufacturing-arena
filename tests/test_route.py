"""nginx 路由脚本：各种写法的配置。"""
import pathlib, subprocess, sys

S = str(pathlib.Path(__file__).resolve().parents[1] / 'deploy' / 'nginx_route.py')


def test_layouts(tmp_path):
    W = tmp_path
    def run(action,confs,base='/arena/',domain='aizzh.cn'):
        for f in W.glob('*'): f.unlink()
        dump=b''
        for i,c in enumerate(confs):
            p=W/f'site{i}.conf';p.write_bytes(c if isinstance(c,bytes) else c.encode());dump+=f'# configuration file {p}:\n'.encode()+p.read_bytes()+b'\n'
        (W/'dump').write_bytes(dump);r=subprocess.run([sys.executable,S,action,str(W),domain,base,'8020'],capture_output=True,text=True);n=W/'new'
        return r.returncode,r.stdout.strip()+r.stderr[-200:],n.read_bytes() if n.exists() else None
    ok='server {\n  listen [::]:443 ssl http2;\n  listen 443 ssl http2;\n  server_name www.aizzh.cn aizzh.cn;\n  location / { proxy_pass http://127.0.0.1:8000; }\n}\n'
    c,o,n=run('add',[ok]);assert c==0 and n.count(b'location ^~ /arena/')==1,(c,o)
    c2,o2,n2=run('add',[n]);assert c2==0 and n2 is None,'再加一次应该不变'
    c3,o3,n3=run('remove',[n]);assert c3==0 and n3==ok.encode(),'去掉以后要和原来一模一样'
    gbk='# 主站配置\n'.encode('gbk')+ok.encode();c,o,n=run('add',[gbk]);assert c==0 and n.startswith('# 主站配置\n'.encode('gbk')) and b'/arena/' in n,(c,o)
    c,o,n=run('add',[ok.replace('location /','location /arena/ { return 200; }\n  location /')]);assert c==1 and '已经有别的' in o,o
    c,o,n=run('add',[ok.replace('location /','location /arenax/ { return 200; }\n  location /')]);assert c==0,o
    c,o,n=run('add',[ok,ok]);assert c==1 and '2 个' in o,o
    c,o,n=run('add',['server { listen 80; server_name aizzh.cn; return 301 https://$host$request_uri; }\n']);assert c==1 and '0 个' in o,o
    c,o,n=run('add',['server { listen 80; server_name aizzh.cn; }\n'+ok+'server { listen 443 ssl; server_name other.cn; location / { return 200 "}{"; } }\n']);assert c==0 and n.index(b'manufacturing-arena')>n.index(b'443'.replace(b'443',b'server {')),o
    c,o,n=run('add',[ok.replace('server_name www.aizzh.cn aizzh.cn;','server_name www.aizzh.cn aizzh.cn; # { 注释里有括号\n  if ($host ~ "^www{1}") { return 301 https://aizzh.cn$request_uri; }')]);assert c==0 and n,o
