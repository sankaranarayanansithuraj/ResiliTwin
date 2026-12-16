"""OSM reference features and horizontal distances only. No changes to routing."""
from pathlib import Path
import json
import geopandas as gpd
import osmnx as ox
from shapely.geometry import box
from shapely import distance, union_all

UTM = 32643
TAGS = {'natural':'water','landuse':['reservoir','basin'],
        'waterway':['drain','ditch','canal','stream','river','riverbank']}
FIELDS = ['name','natural','water','waterway','landuse','intermittent','tunnel','covered']

def classify(raw):
    f = raw.reset_index().reindex(columns=['element','id',*FIELDS,'geometry']).copy()
    f['osm_id'] = f.element.astype(str)+'/'+f.id.astype(str)
    f = f.drop(columns=['element','id']).to_crs(UTM)
    f = f[f.geometry.notna() & ~f.geometry.is_empty & f.geometry.is_valid].copy()
    f['kind'] = ''
    area = f.geom_type.isin(['Polygon','MultiPolygon'])
    line = f.geom_type.isin(['LineString','MultiLineString'])
    f.loc[area & (f.natural.eq('water') | f.landuse.isin(['basin','reservoir']) |
                  f.waterway.eq('riverbank')), 'kind']='water_area'
    f.loc[line & f.waterway.isin(['canal','stream','river']), 'kind']='channel'
    f.loc[line & f.waterway.isin(['drain','ditch']), 'kind']='drain_ditch'
    return f[f.kind!=''].copy()

def process(root,fetch=ox.features_from_polygon):
    base=root/'data'
    out=base/'processed/flood'
    raw=base/'raw/hydrology'
    for folder in [out,raw]:
        folder.mkdir(exist_ok=True,parents=True)
    roads=gpd.GeoDataFrame.from_features(json.loads((base/'processed/bellandur.json').read_text(encoding='utf8'))['roads']['features'],crs=4326).to_crs(UTM)
    if roads.id.isna().any() or not roads.id.is_unique:
        raise ValueError('Check road IDs')
    area=box(*roads.total_bounds).buffer(1000).envelope
    query=gpd.GeoSeries([area],crs=UTM).to_crs(4326).iloc[0]
    ox.settings.cache_folder=raw/'osm-cache'
    ox.settings.use_cache=True
    print('Requesting OpenStreetMap features with a 1 km margin...',flush=True)
    items=fetch(query,tags=TAGS)
    f=classify(items)
    if f.empty:
        raise ValueError('No usable water features returned')
    print('Returned:',len(items),'| Used:',len(f),'| Excluded:',len(items)-len(f))
    result=roads[['id']].rename(columns={'id':'road_id'}).copy()
    for kind in ['water_area','channel','drain_ditch']:
        subset=f[f.kind==kind]
        col=kind+'_m'
        if subset.empty:
            result[col]=float('nan')
        else:
            d=distance(roads.geometry.array,union_all(subset.geometry.array))
            result[col]=d
            result.loc[result[col]>1000,col]=float('nan')
            result[col]=result[col].round(2)
        print(kind,'| features:',len(subset),'| edges within 1 km:',result[col].count(),'| within 100 m:',int((result[col]<=100).sum()))
    print('Named areas:',f.loc[f.kind=='water_area','name'].dropna().unique()[:15].tolist())
    geo=json.loads(f.to_crs(4326).to_json(drop_id=True))
    geo.update(source='© OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright',tags=TAGS,query_bounds=list(query.bounds))
    (out/'hydrology.geojson').write_text(json.dumps(geo,ensure_ascii=False),encoding='utf8')
    result.to_csv(out/'road_water_distance.csv',index=False)
    print('Saved',len(result),'edges to',out)
    print('Blank = no mapped match within 1 km. Zero = 2D intersection or rounded distance.')
if __name__=='__main__':
    process(Path(__file__).resolve().parents[1])
