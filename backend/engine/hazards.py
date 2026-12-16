def road_stress(flood_severity, exposure, protection):
    return max(0, min(1, flood_severity * exposure * (1 - protection)))
