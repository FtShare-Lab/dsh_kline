from unittest.mock import patch
import pytest
from tools.drawing_templates import template_operation
from tools.template_store import manage_templates,load_template
from tools.drawing_requests import DrawingRequest,request_edits
from tools.lines import LineError


def test_saved_recipe_has_no_absolute_coordinates_and_recalculates_bounds():
    state={}
    template_operation(state,'save',name='箱体',drawings=[{'tool':'box_levels','color':'warning'}])
    assert template_operation(state,'list')[0]['templates'][0]['coordinate_policy']=='recalculate_on_target'
    request=DrawingRequest.model_validate(state['templates'][0]['drawings'][0])
    for lower,upper in ((30.60,36.63),(41.42,44.16)):
        edits=request_edits(request,{'result_ref':'a'*64,'summary':{'candidates':[{'lower_price':lower,'upper_price':upper}]}},'rectangle')
        assert len(edits)==3 and edits[0]['candidate_result_ref']=='a'*64
        assert [e['price'] for e in edits[1:]]==[lower,upper]
    assert not request_edits(request,{'summary':{'candidates':[]}},'rectangle')
    with pytest.raises(ValueError):template_operation(state,'save',name='bad',drawings=[{'tool':'rectangle','lower_price':30}])


def test_capacity_replacement_and_persistence_without_touching_watchlist(tmp_path,monkeypatch):
    monkeypatch.setenv('DSH_KLINE_STATE_DIR',str(tmp_path))
    (tmp_path/'watchlist-v1.json').write_text('original')
    for i in range(20):manage_templates('save',str(i),[{'tool':'abc'}])
    with pytest.raises(LineError):manage_templates('save','extra',[{'tool':'abc'}])
    manage_templates('save','0',[{'tool':'box_levels'}])
    assert load_template('0')['drawings'][0]['tool']=='box_levels'
    manage_templates('delete','0')
    with pytest.raises(LineError):load_template('0')
    assert (tmp_path/'watchlist-v1.json').read_text()=='original'
    with pytest.raises(LineError):manage_templates('save','too big',[{'tool':'box_levels'}]*3)


def test_template_box_group_is_one_batch_and_request_replay_does_not_add_objects():
    import asyncio
    import test_chart_edits as fixtures
    from tools.drawing_tasks import draw_many
    f=fixtures.GuardedEditTests();f.setUp()
    try:
        candidate={'result_ref':'d'*64,'summary':{'candidates':[{'lower_price':30,'upper_price':36}]}}
        with patch('tools.drawing_tasks.run_function',return_value=candidate),patch('tools.drawing_tasks.prepare_chart_edit',return_value={'chart_session':'e'*32,'object':{'objects':[{'id':'box'},{'id':'lower'},{'id':'upper'}]}}) as prepare,patch('tools.drawing_tasks.request_chart_apply',return_value={'apply_status':'applied','history_session':'e'*32}):
            args=(f.ref,f.payload['symbol'],'template-1',[{'tool':'box_levels'}])
            result=asyncio.run(draw_many(*args))
            assert result['items'][0]['object_ids']==['box','lower','upper']
            assert len(prepare.call_args.kwargs['edit'].edits)==3
            assert asyncio.run(draw_many(*args))['replayed']
            assert prepare.call_count==1
    finally:f.doCleanups()


def test_template_names_distinguish_group_members_preserve_overrides_and_saved_recipe():
    from copy import deepcopy
    from tools.drawing_templates import template_drawings
    template = {"name":"验收-箱体三线", "drawings":[{"tool":"box_levels","name":None,"lower_name":None,"upper_name":None}]}
    original = deepcopy(template)
    result = template_drawings(template)
    assert template == original
    assert result[0]["name"] == "验收-箱体三线 · 箱体"
    edits = request_edits(DrawingRequest.model_validate(result[0]), {"result_ref":"a"*64,"summary":{"candidates":[{"lower_price":40.22,"upper_price":44.16}]}}, "rectangle")
    assert [e["name"] for e in edits] == ["验收-箱体三线 · 箱体","验收-箱体三线 · 下沿","验收-箱体三线 · 上沿"]
    template["drawings"][0].update(name="自定义框",lower_name="自定义底")
    result = template_drawings(template)[0]
    assert result["name"] == "自定义框" and result["lower_name"] == "自定义底"
    long = template_drawings({"name":"长"*48,"drawings":[{"tool":"box_levels"},{"tool":"box_levels"}]})
    assert long[0]["name"] != long[1]["name"]
    assert all(len(item[key]) <= 48 for item in long for key in ("name","lower_name","upper_name"))
