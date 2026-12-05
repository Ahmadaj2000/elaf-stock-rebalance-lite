from odoo import api, fields, models


class StockLocation(models.Model):
    _inherit = 'stock.location'

    # Odoo 14 has no stock.location.warehouse_id (added in 15). Same rule as the
    # 15 field: the warehouse whose view location is a parent of the location.
    elaf_rb_warehouse_id = fields.Many2one(
        'stock.warehouse', compute='_compute_elaf_rb_warehouse_id', string='Rebalancing Warehouse')

    @api.depends('parent_path')
    def _compute_elaf_rb_warehouse_id(self):
        # sudo: only the warehouse ids are used, the warehouse records are read with the user's rights
        warehouses = self.env['stock.warehouse'].sudo().with_context(active_test=False).search([])
        views = sorted(((wh.view_location_id.parent_path, wh.id) for wh in warehouses
                        if wh.view_location_id.parent_path), key=lambda v: -len(v[0]))
        for location in self:
            path = location.parent_path or ''
            location.elaf_rb_warehouse_id = next((wh_id for view, wh_id in views if path.startswith(view)),
                                                 False)
