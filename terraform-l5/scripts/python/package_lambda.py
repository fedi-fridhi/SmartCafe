from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
root = Path(__file__).resolve().parents[2]
output = root / 'app_artifacts/nat-failover.zip'
output.parent.mkdir(exist_ok=True)
with ZipFile(output, 'w', compression=ZIP_DEFLATED) as z:
    info = ZipInfo('nat_failover.py', date_time=(2020, 1, 1, 0, 0, 0))
    info.compress_type = ZIP_DEFLATED
    z.writestr(info, (root / 'lambda/nat_failover.py').read_bytes())
print(output.name)
