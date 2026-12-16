"""Bellandur lake proximity sensitivity. Exploratory only, no routing changes."""
import json
from pathlib import Path
import geopandas as gpd
import numpy as np
import pandas as pd

CASES = {'Haralur':'way/111563782','Somasundarapalya':'way/287327440'}

def main(base):
    folder = base/'flood'
    df = pd.read_csv(folder/'road_flood_inputs.csv').set_index('road_id',verify_integrity=True)
    roads = json.loads((base/'bellandur.json').read_text(encoding='utf8'))['roads']['features']
    roads = gpd.GeoDataFrame.from_features(roads,crs=4326).set_index('id',verify_integrity=True)
    if set(df.index)!=set(roads.index) or df.empty:
        raise ValueError('Rerun audit_flood_inputs: road IDs differ')
    roads = roads.loc[df.index].to_crs(32643)
    features = json.loads((folder/'hydrology.geojson').read_text(encoding='utf8'))['features']
    water = gpd.GeoDataFrame.from_features(features,crs=4326).to_crs(32643)
    h = df.relative_150m_m
    single = df.single_cell.eq(1)
    if not np.isfinite(h).all() or not df.single_cell.isin([0,1]).all() or not df.lake_m.dropna().between(0,1000).all():
        raise ValueError('Check terrain and distance fields')
    # Unknown beyond the 1 km search requires no zero substitution.
    scenarios = {'tagged':df.lake_m}
    for label,osm in CASES.items():
        match = water[(water.osm_id==osm)&(water.kind=='water_area')]
        if len(match)!=1 or not match.geometry.is_valid.all():
            raise ValueError('Review polygon '+osm)
        d = roads.geometry.distance(match.geometry.iloc[0]).round(2)
        df[label+'_m'] = d.where(d<=1000)
        scenarios['plus_'+label] = np.fmin(df.lake_m,df[label+'_m'])
    scenarios['plus_both'] = df[['lake_m','Haralur_m','Somasundarapalya_m']].min(axis=1)
    rows=[]
    for label,dist in scenarios.items():
        for radius in (50,100,200):
            for cutoff in (0,-0.5,-1):
                flag = dist.le(radius) & h.lt(cutoff)
                rows.append([label,radius,cutoff,int(flag.sum()),int((flag & single).sum()),int((flag & ~single).sum())])
                if radius==100 and cutoff==0:
                    df[label+'_candidate']=flag.astype(int)
    summary=pd.DataFrame(rows,columns=['case','radius_m','height_below_m','edges','single_cell','multi_cell'])
    df['added_by_review']=((df.plus_both_candidate==1)&(df.tagged_candidate==0)).astype(int)
    df.to_csv(folder/'lake_screen.csv')
    summary.to_csv(folder/'lake_sensitivity.csv',index=False)
    print('Directed edges:',len(df),'| Additional candidates if both polygons included:',df.added_by_review.sum())
    print(summary.query("case=='tagged' or (radius_m==100 and height_below_m==0)").to_string(index=False))
    print('Exploratory screen only. Height comparison is strictly less than the displayed cutoff.')

if __name__=='__main__':
    main(Path(__file__).resolve().parents[1]/'data/processed')
