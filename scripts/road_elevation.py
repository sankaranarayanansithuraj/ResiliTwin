"""Extract Copernicus surface heights only. No changes to simulation inputs."""
import csv
import json
from pathlib import Path
import numpy as np
import rasterio
from rasterio.windows import Window


def main(root):
    source = root / 'data/raw/elevation/bellandur_dem.tif'
    out = root / 'data/processed/flood'
    out.mkdir(parents=True, exist_ok=True)
    roads = json.loads((root / 'data/processed/bellandur.json').read_text(encoding='utf-8'))['roads']['features']
    lines = {}
    for f in roads:
        key = f['properties']['id']
        xy = np.asarray(f['geometry']['coordinates'], dtype=float)
        if not key or key in lines or f['geometry']['type'] != 'LineString' or xy.shape[1:] != (2,) or len(xy)<2 or not np.isfinite(xy).all():
            raise ValueError(f'Invalid or duplicate road: {key}')
        lines[key] = xy
    coords = np.vstack(list(lines.values()))
    with rasterio.open(source) as src:
        if src.crs != rasterio.crs.CRS.from_epsg(4326) or src.count != 1:
            raise ValueError('Expected single-band EPSG:4326 DSM')
        left, bottom = coords.min(axis=0)
        right, top = coords.max(axis=0)
        r,c = src.index(left, top)
        end_r,end_c = src.index(right, bottom)
        if min(r,c)<0 or end_r>=src.height or end_c>=src.width:
            raise ValueError('Tile misses some roads')
        # Pad by two cells for rounding at the network boundary.
        win = Window(c-2,r-2,end_c-c+5,end_r-r+5).intersection(Window(0,0,src.width,src.height))
        transform = src.window_transform(win)
        z = src.read(1,window=win,masked=True).astype('float32').filled(np.nan)
        z[~np.isfinite(z)] = np.nan
        with rasterio.open(out/'bellandur_clip.tif','w',driver='GTiff',width=z.shape[1],
                           height=z.shape[0],count=1,crs=src.crs,transform=transform,
                           dtype='float32',nodata=np.nan,compress='deflate') as dst:
            dst.write(z,1)
            dst.update_tags(source='Copernicus GLO-30 N12 E077',units='metres',quantity='surface elevation')
    complete = partial = missing = 0
    medians = []
    with (out/'road_elevation.csv').open('w',newline='',encoding='utf-8') as file:
        writer = csv.writer(file)
        writer.writerow(['road_id','sampled_cells','valid_cells','min_m','median_m','max_m','coverage'])
        for key,xy in lines.items():
            # Densify each segment to <= 1/3 pixel. Count each sampled cell once per edge.
            cells = set()
            for a,b in zip(xy,xy[1:]):
                n = max(1,int(np.ceil(3*np.linalg.norm((b-a)/[transform.a,transform.e]))))
                for x,y in np.linspace(a,b,n+1):
                    col,row = (~transform)*(x,y)
                    cells.add((int(row),int(col)))
            vals = np.array([z[i,j] for i,j in cells])
            vals = vals[np.isfinite(vals)]
            if not len(vals):
                missing += 1
                writer.writerow([key,len(cells),0,'','','','missing'])
                continue
            full = len(vals)==len(cells)
            complete += int(full)
            partial += int(not full)
            median = float(np.median(vals))
            if full:
                medians.append(median)
            writer.writerow([key,len(cells),len(vals),round(float(vals.min()),2),round(median,2),
                             round(float(vals.max()),2),'complete' if full else 'partial'])
    print('Clip width x height:',z.shape[1],'x',z.shape[0])
    print('Road edges:',len(lines),'| Complete:',complete,'| Partial:',partial,'| Missing:',missing)
    if medians:
        print('Complete edge medians in metres (min / median / max):',np.round(np.percentile(medians,[0,50,100]),2))
    print('Output:',out)
    if partial or missing:
        raise SystemExit('Review incomplete coverage in the CSV before using the results.')


if __name__ == '__main__':
    main(Path(__file__).resolve().parents[1])
