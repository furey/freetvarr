export const up = async (knex) => {
  await knex.schema.alterTable('recordings', (t) => {
    t.string('remux_status')
    t.timestamp('remuxed_at')
    t.text('ad_backup_path')
  })
}

export const down = async (knex) => {
  await knex.schema.alterTable('recordings', (t) => {
    t.dropColumn('remux_status')
    t.dropColumn('remuxed_at')
    t.dropColumn('ad_backup_path')
  })
}
