export const up = async (knex) => {
  await knex.schema.alterTable('pending_skips', (t) => {
    t.integer('season').nullable()
    t.integer('episode').nullable()
    t.string('episode_title').nullable()
    t.string('episode_uri').nullable()
  })
}

export const down = async (knex) => {
  await knex.schema.alterTable('pending_skips', (t) => {
    t.dropColumn('season')
    t.dropColumn('episode')
    t.dropColumn('episode_title')
    t.dropColumn('episode_uri')
  })
}
