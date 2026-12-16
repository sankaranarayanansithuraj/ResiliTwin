"""Offline audit of ResiliTwin terrain and OSM proximity. No hazard scores."""
from pathlib import Path
import json
import geopandas as gp
import pandas as pd
import numpy as np
from shapely import distance, union_all


def main(base):
    folder = base/'flood'
    def layer(path):
        data = json.loads(path.read_text(encoding='utf-8'))
        features = data.get('roads',data)['features']
        g = gp.GeoDataFrame.from_features(features, crs=4326).to_crs(32643)
        if g.empty or not g.is_valid.all() or g.geometry.is_empty.any():
            raise ValueError(f'Check geometries in {path}')
        return g
    roads = layer(base/'bellandur.json')
    hydro = layer(folder/'hydrology.geojson')
    df = pd.DataFrame({'road_id':roads['id']})
    for filename in ['road_terrain.csv','road_water_distance.csv']:
        table = pd.read_csv(folder/filename)
        if table.road_id.isna().any() or set(table.road_id)!=set(df.road_id):
            raise ValueError('Missing or unmatched road IDs in '+filename)
        df = df.merge(table,on='road_id',validate='one_to_one',sort=False)
    if not np.isfinite(df[['median_m','relative_150m_m','surface_slope_deg']]).all().all():
        raise ValueError('Incomplete terrain values')
    area = hydro.kind.eq('water_area')
    lake = area & hydro.water.eq('lake')
    if not lake.any():
        raise ValueError('No polygons tagged water=lake')
    review = hydro.loc[area & ~lake,['osm_id','name','water','landuse','waterway']].copy()
    print('Matched directed edges:',len(df),'| Single-cell:',int(df.single_cell.sum()))
    print('Lake polygons:',int(lake.sum()),'| Other water polygons:',len(review))
    print('Tagged lakes:',sorted(hydro.loc[lake,'name'].dropna().unique()))
    for name,mask in [('water_area',area),('channel',hydro.kind.eq('channel')),
                      ('drain_ditch',hydro.kind.eq('drain_ditch')),('lake',lake)]:
        col=name+'_m'
        values=distance(roads.geometry.array,union_all(hydro.loc[mask,'geometry'].array))
        values=np.where(values<=1000,values,np.nan)
        if name=='lake':
            df[col]=values.round(2)
        elif not np.allclose(df[col].to_numpy(dtype=float),values,atol=.011,rtol=0,equal_nan=True):
            raise ValueError('Distances disagree with hydrology.geojson: '+col)
        print(col,'| mapped within 1 km:',int(df[col].count()),'| blank:',int(df[col].isna().sum()),
              '| within 100 m:',int(df[col].le(100).sum()))
    changed = df.water_area_m.notna() & (df.lake_m.isna() | (df.lake_m>df.water_area_m+.011))
    print('All-water distance shorter than lake distance or lake outside cutoff:',int(changed.sum()))
    print('Relative height below zero and within 100 m of a tagged lake:',
          int((df.relative_150m_m.lt(0)&df.lake_m.le(100)).sum()))
    review.to_csv(folder/'non_lake_review.csv',index=False)
    df.to_csv(folder/'road_flood_inputs.csv',index=False)
    print('Saved road_flood_inputs.csv and non_lake_review.csv. Screening only.')


if __name__=='__main__':
    main(Path(__file__).resolve().parents[1]/'data/processed')
