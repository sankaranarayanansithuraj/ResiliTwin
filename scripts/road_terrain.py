"""Local DSM position and surface slope. No flood classification or routing changes."""
import csv
import json
from pathlib import Path
import numpy as np
import rasterio
from rasterio.windows import Window


def metrics(z, dx, dy):
    # Eight-cell padding covers the 150 m disk and central differences.
    center = z[8:-8,8:-8]
    offsets = [(r,c) for r in range(-7,8) for c in range(-7,8)
               if 0 < np.hypot(r*dy,c*dx) <= 150]
    if not offsets or min(dx,dy)*8 <= 150:
        raise ValueError('Expected approximately 30 m GLO-30 cells')
    neighbors = np.stack([z[8+r:8+r+center.shape[0],8+c:8+c+center.shape[1]] for r,c in offsets])
    relative = center - np.median(neighbors,axis=0)
    gy,gx = np.gradient(z,dy,dx)
    slope = np.degrees(np.arctan(np.hypot(gx,gy)))[8:-8,8:-8]
    return relative,slope


def main(root):
    folder = root/'data/processed/flood'
    roads = json.loads((root/'data/processed/bellandur.json').read_text(encoding='utf8'))['roads']['features']
    with (folder/'road_elevation.csv').open(encoding='utf8') as f:
        rows = list(csv.DictReader(f))
    prior = {row['road_id']:row for row in rows}
    if len(prior)!=len(rows) or len(rows)!=len(roads) or set(prior)!={f['properties']['id'] for f in roads}:
        raise ValueError('Road IDs differ. Rerun scripts.road_elevation')
    with rasterio.open(folder/'bellandur_clip.tif') as clip, rasterio.open(root/'data/raw/elevation/bellandur_dem.tif') as src:
        tr = clip.transform
        if src.crs != clip.crs or src.crs.to_epsg()!=4326 or not tr.is_rectilinear:
            raise ValueError('Expected aligned WGS84 rasters')
        r,c = src.index(*clip.xy(0,0))
        win = Window(c-8,r-8,clip.width+16,clip.height+16)
        z = src.read(1,window=win,boundless=True,masked=True).astype(float).filled(np.nan)
        if not np.isfinite(z).all() or not np.allclose(z[8:-8,8:-8],clip.read(1),rtol=0,atol=0):
            raise ValueError('Missing cells or mismatched clip. Check original tile.')
        lat = np.radians((clip.bounds.top+clip.bounds.bottom)/2)
        dx = abs(tr.a)*111320*np.cos(lat)
        dy = abs(tr.e)*(111132-560*np.cos(2*lat))
    rel,slope = metrics(z,dx,dy)
    output=[]
    for feature in roads:
        key=feature['properties']['id']
        xy=np.asarray(feature['geometry']['coordinates'],dtype=float)
        cells=set()
        for a,b in zip(xy,xy[1:]):
            n=max(1,int(np.ceil(3*np.linalg.norm((b-a)/[tr.a,tr.e]))))
            for x,y in np.linspace(a,b,n+1):
                col,row=(~tr)*(x,y)
                if not (0<=row<rel.shape[0] and 0<=col<rel.shape[1]):
                    raise ValueError('Road outside clip: '+key)
                cells.add((int(row),int(col)))
        i,j=np.array(sorted(cells)).T
        old=prior[key]
        if len(cells)!=int(old['valid_cells']) or abs(np.median(z[i+8,j+8])-float(old['median_m']))>0.011:
            raise ValueError('Sampling mismatch: '+key)
        output.append([key,len(cells),int(len(cells)==1),old['median_m'],float(np.median(rel[i,j])),float(np.median(slope[i,j]))])
    path=folder/'road_terrain.csv'
    with path.open('w',newline='',encoding='utf8') as f:
        writer=csv.writer(f)
        writer.writerow(['road_id','cells','single_cell','median_m','relative_150m_m','surface_slope_deg'])
        for row in output:
            writer.writerow(row[:4]+[round(v,3) for v in row[4:]])
    print('Directed edges:',len(output),'| Single-cell edges:',sum(row[2] for row in output))
    for k,label in [(4,'Relative height (m)'),(5,'Surface slope (degrees)')]:
        print(label,'P10 / P50 / P90:', np.round(np.percentile([row[k] for row in output],[10,50,90]),3))
    print('Saved:',path)


if __name__=='__main__':
    main(Path(__file__).resolve().parents[1])
