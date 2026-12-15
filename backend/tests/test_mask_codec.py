import numpy as np
from app.services.mask_codec import encode_rle, decode_rle, save_mask, load_mask


def test_roundtrip(tmp_path):
    mask = np.zeros((12,18),np.uint8)
    mask[3:8,7:12] = 1
    mask[4,8] = 0
    path = tmp_path/"crop.png"
    assert save_mask(path,mask) == dict(offset_x=7, offset_y=3, mask_width=5, mask_height=5)
    crop = load_mask(path)
    assert np.array_equal(crop,mask[3:8,7:12])
    assert encode_rle(crop) == [0,6,1,18]
    for m in (mask,crop,1-mask,np.zeros_like(mask)):
        assert np.array_equal(decode_rle(encode_rle(m),*m.shape),m)


def test_pixel_hits(client,uri):
    client.post("inference/"+uri,json={"use_mock":True}).raise_for_status()
    masks = client.get(uri+"/masks").json()["masks"]
    assert len(masks)==2
    first = masks[0]
    assert decode_rle(first["rle"],first["height"],first["width"])[0,0] == 0

    def hits(x,y):
        return client.post(uri+"/hit-test",json=dict(x=x,y=y)).json()["hits"]

    assert not hits(first["offset_x"]+.99,first["offset_y"]+.99)
    assert len(hits(130,100))==1
    client.post(uri+"/teeth",json=dict(geometry_type="bbox",bbox_x1=200,bbox_x2=201,
                                      bbox_y1=100,bbox_y2=101)).raise_for_status()
    assert [h["hit_source"] for h in hits(200.99,100.99)] == ["mask","mask","bbox"]
