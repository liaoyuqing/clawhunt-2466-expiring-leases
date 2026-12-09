import subprocess, json, re
import urllib.request
url = 'https://codeload.github.com/liaoyuqing/clawhunt-2466-expiring-leases/tar.gz/refs/heads/main'
data = urllib.request.urlopen(url, timeout=120).read()
print('TAR_BYTES', len(data))
import hashlib
print('SHA256', hashlib.sha256(data).hexdigest().upper())
open('c2466b.tar.gz','wb').write(data)
out = subprocess.run(['tar','-tzf','c2466b.tar.gz'], capture_output=True, text=True).stdout.strip().splitlines()
print('ENTRIES', len(out))
print('FILES', len([x for x in out if not x.endswith('/')]))
for p in ['docs/checks/ac-states.log','samples/leases-expiring-sample.csv','evidence/ac1.png','README.md']:
    print('HAS', p, any(x.endswith(p) for x in out))
subprocess.run(['tar','-xzf','c2466b.tar.gz','-C','.']) 
csvb = open('clawhunt-2466-expiring-leases-main/samples/leases-expiring-sample.csv','rb').read()
s = csvb.decode('utf-8')
print('CSV_BYTES', len(csvb), 'BOM', csvb[:3].hex().upper(), 'CRLF', s.count('\r\n'), 'SEGS', len(s.split('\r\n')), 'ENDS_CRLF', s.endswith('\r\n'))
log = open('clawhunt-2466-expiring-leases-main/docs/checks/ac-states.log', encoding='utf-8').read()
L = [x for x in re.split('\r?\n', log) if x.strip()]
print('AC_STATES_LINES', len(L), 'AC4', len([x for x in L if x.startswith('AC4')]), 'CR_CHARS', log.count('\r'))