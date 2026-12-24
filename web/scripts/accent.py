"""화면 사진에서 자몽·오렌지·노랑 계열이 차지하는 비율. 기준: 10% 이하. 쓰는 법: python3 scripts/accent.py 폴더"""
import sys, glob, os
import numpy as np
from PIL import Image
for f in sorted(glob.glob(sys.argv[1] + '/*.png')):
    a = np.asarray(Image.open(f).convert('RGB').convert('HSV')).astype(int)
    h, s, v = a[..., 0], a[..., 1], a[..., 2]
    warm = (h < 40) | (h > 245)          # 빨강~노랑
    strong = (warm & (s > 90) & (v > 120)).mean() * 100
    pale = (warm & (s > 12) & (s <= 90) & (v > 200)).mean() * 100
    print(f'{os.path.basename(f):24} 진한색 {strong:5.1f}%  옅은색 {pale:5.1f}%')
